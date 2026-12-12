const migrationDb=()=>{if(!getApps().length)initializeApp();return getFirestore();};
const onRequest=(options,handler)=>firebaseOnRequest(options,migrationHttp(migrationDb,handler));
const onSchedule=(options,handler)=>firebaseOnSchedule(options,(...args)=>withMigrationLease(migrationDb(),'scheduled',()=>handler(...args)));
import {migrationHttp,withMigrationLease} from './migration-runtime.js';
import {systemDatabase} from './system-layout.js';
import {peopleDatabase} from './people-layout.js';
import {serviceCollections} from './service-layout.js';
import { readSystemAdminAccess, LEGACY_HEAD_EMAILS } from './system-admin-access.js';
import { getApps, initializeApp } from "firebase-admin/app";
import { authorizePushRequest, pushErrorResponse } from "./push-http.js";
import { getAppCheck } from "firebase-admin/app-check";
import { consumePushQuota, savePushSubscription, MAX_PUSH_DEVICES } from "./push-limits.js";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { defineSecret, defineString, defineBoolean } from "firebase-functions/params";
import { onRequest as firebaseOnRequest } from "firebase-functions/v2/https";
import { onSchedule as firebaseOnSchedule } from "firebase-functions/v2/scheduler";
import webpush from "web-push";
import {
  buildNotificationPayload,
  isExpiredPushError,
  normalizeMeta,
  normalizeSubscription,
  normalizeVapidKey,
  subscriptionId
} from "./push-core.js";
import {
  buildRequesterBookingNotification,
  buildMeetingReminderNotification,
  buildStaffBookingNotification,
  canReceiveMeetingStaffPush,
  getPersonnelAutoApprovalReason,
  getDueMeetingReminder
} from "./meeting-notifications.js";

if (!getApps().length) initializeApp();

const runtimeDatabase = async () => systemDatabase(await peopleDatabase(getFirestore()));
const vapidPublicKey = defineString("WEB_PUSH_VAPID_PUBLIC_KEY", { default: "" });
const vapidPrivateKey = defineSecret("WEB_PUSH_VAPID_PRIVATE_KEY");
const vapidSubject = defineString("WEB_PUSH_VAPID_SUBJECT", { default: "mailto:admin@example.com" });
const enforcePushAppCheck = defineBoolean("PUSH_ENFORCE_APP_CHECK", { default: false });
const pushHttpOptions = { maxInstances: 2, concurrency: 20, timeoutSeconds: 30 };
const COLLECTION = "pushSubscriptions";
const bookingCollection = db => db.runTransaction(async tx => (await serviceCollections(db, tx, 'rooms')).meetingRoomBookings);
const STAFF_COLLECTION = "staffProfiles";
const EVENT_COLLECTION = "pushNotificationEvents";

function applyCors(req, res) {
  res.set("Access-Control-Allow-Origin", req.get("origin") || "*");
  res.set("Vary", "Origin");
  res.set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-SGCU-Layout-Epoch, X-Firebase-AppCheck");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).send("");
    return true;
  }
  return false;
}

async function requireUser(req, action, db) {
  return authorizePushRequest(req, action, {
    enforceAppCheck: enforcePushAppCheck.value(),
    verifyAppCheck: token => getAppCheck().verifyToken(token),
    verifyIdToken: (token, revoked) => getAuth().verifyIdToken(token, revoked),
    consumeQuota: (uid, name) => consumePushQuota(db, uid, name)
  });
}

function handleError(res, error) {
  const result = pushErrorResponse(error);
  if (result.retryAfter) res.set("Retry-After", result.retryAfter);
  if (result.status === 405) res.set("Allow", "POST, OPTIONS");
  // Do not log tokens, endpoint URLs, payloads or downstream HTTP response bodies.
  if (result.status === 500) console.error("push endpoint failed", { code: error?.code || "internal-error" });
  res.status(result.status).json({ ok: false, error: result.error });
}

export const pushConfig = onRequest(pushHttpOptions, (req, res) => {
  if (applyCors(req, res)) return;
  res.set("Cache-Control", "public, max-age=300");
  res.json({ applicationServerKey: vapidPublicKey.value() });
});

export const subscribePush = onRequest(pushHttpOptions, async (req, res) => {
  if (applyCors(req, res)) return;
  try {
    const db = await runtimeDatabase();
    const user = await requireUser(req, "subscribe", db);
    const subscription = normalizeSubscription(req.body?.subscription);
    const id = subscriptionId(subscription.endpoint);
    await savePushSubscription(db, user.uid, id, {
      email: (user.email || "").toLowerCase(),
      subscription,
      meta: normalizeMeta(req.body?.meta),
      active: true
    }, FieldValue.serverTimestamp());
    res.json({ ok: true, id });
  } catch (error) {
    handleError(res, error);
  }
});

export const unsubscribePush = onRequest(pushHttpOptions, async (req, res) => {
  if (applyCors(req, res)) return;
  try {
    const db = await runtimeDatabase();
    const user = await requireUser(req, "unsubscribe", db);
    const endpoint = (req.body?.endpoint || "").toString().trim();
    if (!endpoint) throw new Error("invalid-push-endpoint");
    const ref = db.collection(COLLECTION).doc(subscriptionId(endpoint));
    await db.runTransaction(async transaction => {
      const snap = await transaction.get(ref);
      if (snap.exists && snap.data()?.uid !== user.uid) throw new Error("unauthenticated");
      transaction.delete(ref);
    });
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error);
  }
});

export const testPush = onRequest({ ...pushHttpOptions, secrets: [vapidPrivateKey] }, async (req, res) => {
  if (applyCors(req, res)) return;
  try {
    const db = await runtimeDatabase();
    const user = await requireUser(req, "test", db);
    const publicKey = normalizeVapidKey(vapidPublicKey.value());
    const privateKey = normalizeVapidKey(vapidPrivateKey.value());
    if (!publicKey || !privateKey) throw new Error("push-not-configured");
    webpush.setVapidDetails(vapidSubject.value(), publicKey, privateKey);

    const snapshots = await db.collection(COLLECTION)
      .where("uid", "==", user.uid)
      .limit(MAX_PUSH_DEVICES)
      .get();
    const payload = buildNotificationPayload({
      title: "ทดสอบ Push Notification",
      body: "อุปกรณ์นี้รับการแจ้งเตือนจากเซิร์ฟเวอร์ได้แล้ว",
      url: "/#login"
    });
    let sent = 0;
    let removed = 0;
    await Promise.all(snapshots.docs.map(async (doc) => {
      if (doc.data()?.active !== true) return;
      try {
        await webpush.sendNotification(normalizeSubscription(doc.data().subscription), payload, { timeout: 10_000 });
        sent += 1;
      } catch (error) {
        if (isExpiredPushError(error)) {
          await doc.ref.delete();
          removed += 1;
          return;
        }
        throw error;
      }
    }));
    res.json({ ok: true, sent, removed });
  } catch (error) {
    handleError(res, error);
  }
});

async function claimPushEvent(db, eventId) {
  if (!eventId) return true;
  try {
    await db.collection(EVENT_COLLECTION).doc(subscriptionId(eventId)).create({
      createdAt: FieldValue.serverTimestamp()
    });
    return true;
  } catch (error) {
    if (error?.code === 6 || error?.code === "already-exists") return false;
    throw error;
  }
}

async function sendPushToEmails(db, emails, notification) {
  const recipients = new Set(Array.from(emails || [], (email) => (email || "").toString().trim().toLowerCase()).filter(Boolean));
  if (!recipients.size || !notification) return { sent: 0, removed: 0 };
  const publicKey = normalizeVapidKey(vapidPublicKey.value());
  const privateKey = normalizeVapidKey(vapidPrivateKey.value());
  webpush.setVapidDetails(vapidSubject.value(), publicKey, privateKey);
  const targets = [];
  for (const email of recipients) {
    const snapshot = await db.collection(COLLECTION).where("email", "==", email).limit(MAX_PUSH_DEVICES).get();
    targets.push(...snapshot.docs.filter(doc => doc.data()?.active === true));
  }
  const payload = buildNotificationPayload(notification);
  let sent = 0;
  let removed = 0;
  await Promise.all(targets.map(async (doc) => {
    try {
      await webpush.sendNotification(normalizeSubscription(doc.data().subscription), payload, { timeout: 10_000 });
      sent += 1;
    } catch (error) {
      if (isExpiredPushError(error)) {
        await doc.ref.delete();
        removed += 1;
        return;
      }
      console.error("push delivery failed", { subscriptionId: doc.id, statusCode: error?.statusCode });
    }
  }));
  return { sent, removed };
}

async function getMeetingStaffEmails(db) {
  const profiles = await db.collection(STAFF_COLLECTION).get();
  const access = await readSystemAdminAccess(db, '');
  const emails = new Set(access.initialized ? access.members.map(member => member.email) : LEGACY_HEAD_EMAILS);
  profiles.docs.forEach((doc) => {
    const data = doc.data() || {};
    const email = (data.email || doc.id || "").toString().trim().toLowerCase();
    if (email && canReceiveMeetingStaffPush(data, email, { legacyHeads: !access.initialized })) emails.add(email);
  });
  return emails;
}

async function isStaffUser(db, user) {
  const email = (user.email || "").toString().trim().toLowerCase();
  const access = await readSystemAdminAccess(db, user.uid, email);
  if ((user.email_verified === true && access.active) || (!access.initialized && LEGACY_HEAD_EMAILS.includes(email))) return true;
  const profile = await db.collection(STAFF_COLLECTION).doc(email).get();
  const data = profile.data();
  return profile.exists && data?.active !== false && data?.disabled !== true &&
    !!(data.role || data.positionCodeYY || data.divisionCodeYY || data.positions?.length || data.allowedPages?.length);
}

function bookingVersionKey(bookingId, booking) {
  const updatedAt = booking.updatedAt?.toMillis?.() || booking.updatedAt?._seconds || booking.updatedAt || "";
  return ["meeting", bookingId, booking.status || "", updatedAt].join("|");
}

export const dispatchMeetingPush = onRequest({ ...pushHttpOptions, secrets: [vapidPrivateKey] }, async (req, res) => {
  if (applyCors(req, res)) return;
  try {
    const db = await runtimeDatabase();
    const user = await requireUser(req, "meeting", db);
    const bookingId = (req.body?.bookingId || "").toString().trim();
    const previousStatus = (req.body?.previousStatus || "").toString().trim().toLowerCase();
    if (!bookingId || bookingId.length > 200 || bookingId.includes("/")) throw new Error("invalid-booking-id");
    const snapshot = await db.runTransaction(async tx => { const paths = await serviceCollections(db, tx, 'rooms'); return tx.get(db.collection(paths.meetingRoomBookings).doc(bookingId)); });
    if (!snapshot.exists) throw new Error("booking-not-found");
    const booking = snapshot.data() || {};
    const actorEmail = (user.email || "").toString().trim().toLowerCase();
    const requesterEmail = (booking.requesterEmail || "").toString().trim().toLowerCase();
    const staffActor = await isStaffUser(db, user);
    const staffNotification = buildStaffBookingNotification(previousStatus ? { status: previousStatus } : null, booking);
    const requesterNotification = buildRequesterBookingNotification(previousStatus ? { status: previousStatus } : null, booking);
    if (staffNotification && actorEmail !== requesterEmail && !staffActor) throw new Error("unauthenticated");
    if (requesterNotification && !staffActor) throw new Error("unauthenticated");
    if (!staffNotification && !requesterNotification) {
      res.json({ ok: true, sent: 0, skipped: true });
      return;
    }
    const eventKey = bookingVersionKey(bookingId, booking);
    if (!(await claimPushEvent(db, eventKey))) {
      res.json({ ok: true, sent: 0, duplicate: true });
      return;
    }
    const results = await Promise.all([
      staffNotification ? sendPushToEmails(db, await getMeetingStaffEmails(db), staffNotification) : null,
      requesterNotification?.email ? sendPushToEmails(db, [requesterNotification.email], requesterNotification) : null
    ]);
    res.json({ ok: true, sent: results.reduce((sum, result) => sum + (result?.sent || 0), 0) });
  } catch (error) {
    handleError(res, error);
  }
});

const BOOKING_PAGE_SIZE = 100;
const BOOKING_CONCURRENCY = 8;

async function scanBookings(db, status, processBooking) {
  const collection = db.collection(await bookingCollection(db));
  // Document IDs stay stable when auto-approval removes rows from the pending query.
  const query = collection.where("status", "==", status).orderBy("__name__").limit(BOOKING_PAGE_SIZE);
  let cursor;
  let scanned = 0;
  do {
    const page = await (cursor ? query.startAfter(cursor) : query).get();
    const docs = page.docs;
    scanned += docs.length;
    for (let i = 0; i < docs.length; i += BOOKING_CONCURRENCY) {
      // Drain in-flight work before releasing the migration lease on failure.
      const results = await Promise.allSettled(docs.slice(i, i + BOOKING_CONCURRENCY).map(processBooking));
      const failure = results.find(result => result.status === "rejected");
      if (failure) throw failure.reason;
    }
    cursor = docs.length === BOOKING_PAGE_SIZE ? docs.at(-1).id : null;
  } while (cursor);
  return scanned;
}

export const sendMeetingReminders = onSchedule({
  schedule: "every 5 minutes",
  timeZone: "Asia/Bangkok",
  memory: "512MiB",
  secrets: [vapidPrivateKey],
  retryCount: 1
}, async () => {
  const db = await runtimeDatabase();
  const nowMs = Date.now();
  let autoApproved = 0;
  let autoApprovalNotifications = 0;
  const pendingScanned = await scanBookings(db, "pending", async (pendingDoc) => {
    const initialBooking = pendingDoc.data() || {};
    if (!getPersonnelAutoApprovalReason(initialBooking, nowMs)) return;
    const approvedBooking = await db.runTransaction(async (transaction) => {
      const paths = await serviceCollections(db, transaction, 'rooms');
      if (pendingDoc.ref.parent.path !== paths.meetingRoomBookings) return null;
      const latestSnapshot = await transaction.get(pendingDoc.ref);
      if (!latestSnapshot.exists) return null;
      const latestBooking = latestSnapshot.data() || {};
      const reason = getPersonnelAutoApprovalReason(latestBooking, nowMs);
      if (!reason) return null;
      transaction.update(pendingDoc.ref, {
        status: "approved",
        autoApprovedAt: FieldValue.serverTimestamp(),
        autoApprovalReason: reason,
        updatedAt: FieldValue.serverTimestamp()
      });
      return { ...latestBooking, status: "approved", autoApprovalReason: reason };
    });
    if (!approvedBooking) return;
    autoApproved += 1;
    const notification = buildRequesterBookingNotification(initialBooking, approvedBooking);
    if (!notification?.email) return;
    const eventKey = ["meeting-auto-approved", pendingDoc.id].join("|");
    if (!(await claimPushEvent(db, eventKey))) return;
    const result = await sendPushToEmails(db, [notification.email], notification);
    autoApprovalNotifications += result.sent;
  });

  let reminderCandidates = 0;
  let due = 0;
  let sent = 0;
  let duplicates = 0;
  const reminderScanned = await scanBookings(db, "approved", async (doc) => {
    // Only re-read candidates. A cancellation or reschedule can invalidate the snapshot.
    if (!getDueMeetingReminder(doc.data(), nowMs)) return;
    reminderCandidates += 1;
    const booking = await db.runTransaction(async tx => {
      const paths = await serviceCollections(db, tx, 'rooms');
      if (doc.ref.parent.path !== paths.meetingRoomBookings) return null;
      return (await tx.get(doc.ref)).data();
    });
    if (!booking || booking.status !== 'approved') return;
    const reminder = getDueMeetingReminder(booking, nowMs);
    if (!reminder) return;
    due += 1;
    const notification = buildMeetingReminderNotification(booking, reminder.minutesBefore);
    if (!notification?.email) return;
    const eventKey = ["meeting-reminder", doc.id, reminder.startMs, reminder.minutesBefore].join("|");
    if (!(await claimPushEvent(db, eventKey))) {
      duplicates += 1;
      return;
    }
    const result = await sendPushToEmails(db, [notification.email], notification);
    sent += result.sent;
  });
  console.log("meeting automation processed", {
    durationMs: Date.now() - nowMs,
    pendingScanned,
    autoApproved,
    autoApprovalNotifications,
    reminderScanned,
    reminderCandidates,
    due,
    sent,
    duplicates
  });
});

// Isolated project management API and offsite backups; no import or grants at startup.
export { projectLiveApi, projectLiveBackup } from './project-live/cloud.mjs';

export { authDirectory } from './auth-directory-cloud.js';

export { systemAdmins } from './system-admin-cloud.js';
export { academicYears } from './academic-years-cloud.js';
export { staffYears } from './staff-year-mutations-cloud.js';

export {budgetRequests} from './budget-requests-cloud.js';

export {budgetRounds} from './budget-rounds-cloud.js';

export {syncStaffAccounts} from './staff-accounts-cloud.js';

export {retention,expireRetainedData} from "./retention-cloud.js";
