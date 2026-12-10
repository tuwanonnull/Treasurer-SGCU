// Calendar retention periods use Bangkok local dates; never approximate a year as 365 days.
export const DAY = 86400000;
export const POLICY_VERSION = 1;
export function millis(value) {
  if (value == null || value === '') return null;
  const n = typeof value?.toMillis === 'function' ? value.toMillis()
    : typeof value?.seconds === 'number' ? value.seconds * 1000
    : value instanceof Date ? value.getTime()
    : typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(n) ? n : null;
}
export function addMonths(value, months) {
  const n = millis(value); if (n === null) return null;
  const d = new Date(n + 7 * 3600000), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last)); return d.getTime() - 7 * 3600000;
}
export const held = d => d.retentionHold === true || d.underReview === true || d.disputed === true;
export const isTreasurer = p => { const name=String(p.name || p.position || '').trim(); return name ? name === 'เหรัญญิก' : /^SGCU\d{2}\.10\.00\.01-\d+$/.test(p.code || p.positionCode || ''); };
export const positionYear = p => p.academicYear || (/^SGCU(\d{2})\.10\./.exec(p.code || p.positionCode || '')?.[1] ? '25' + /^SGCU(\d{2})/.exec(p.code || p.positionCode)[1] : '');
export const livePosition = (p, now = Date.now()) => p.active !== false && !p.revoked && !p.revokedAt && !p.retentionSuspended && (millis(p.retentionExpiresAt) === null || millis(p.retentionExpiresAt) > now);
export function canRenew(profile, year, now = Date.now()) {
  if (!profile || profile.active === false || profile.disabled === true) return false;
  const positions = profile.positions?.length ? profile.positions : [profile];
  return positions.some(p => isTreasurer(p) && livePosition(p, now) && positionYear(p) === year);
}
export function staffDeadline(position, application, profile, config, now = Date.now()) {
  if (isTreasurer(position)) return {state:'exempt', reason:'treasurer'};
  const anchor = millis(position.retentionStartedAt) ?? millis(application?.createdAt) ?? millis(application?.submittedAt) ?? millis(position.appliedAt) ?? millis(position.approvedAt) ?? millis(profile.createdAt) ?? millis(config.legacyStartedAt);
  if (anchor === null) return {state:'hold', reason:'missing-release-date'};
  const expiresAt = millis(position.retentionExpiresAt) ?? addMonths(anchor, 24);
  const deleteAt = expiresAt + 30 * DAY;
  const state = held(profile) || held(position) ? 'hold' : now >= deleteAt ? 'delete' : now >= expiresAt ? 'suspended' : now >= expiresAt - 30 * DAY ? 'warning' : 'keep';
  return {state, reason:state==='hold'?'review-hold':'staff-two-years', anchor, expiresAt, deleteAt, finalWarning:now >= deleteAt-7*DAY};
}
export const AUDIT_COLLECTIONS = ['auditLogs','systemAdminAudit','staffYearAudit','academicYearAudit','retentionAudit'];
export const COLLECTIONS = ['borrowAssetRequests','meetingRoomBookings','borrowProjects','staffApplications','organizationRepresentativeApplications','authEmailAccess','budgetApprovalRequests','budgetMeetings','budgetMeetingPolls',...AUDIT_COLLECTIONS];
const terminal = ['rejected','cancelled','canceled'];
const first = (d, keys) => keys.map(k=>millis(d[k])).find(v=>v!==null) ?? null;
export function recordDeadline(collection, d, config, now = Date.now(), id = '') {
  if (held(d)) return {state:'hold', reason:'review-hold'};
  let anchor=null, months=15;
  if (AUDIT_COLLECTIONS.includes(collection)) {
    months=24; anchor=first(d,['at','createdAt','timestamp','deletedAt']);
  } else if (collection==='borrowAssetRequests') {
    if (!['returned',...terminal].includes(d.status)) return {state:'hold',reason:'unfinished'};
    anchor=first(d,['closedAt',d.status==='returned'?'returnedAt':'cancelledAt','reviewedAt','updatedAt']);
  } else if (collection==='meetingRoomBookings') {
    if (d.cancelRequested || d.rescheduleRequested || d.cancelRequestStatus==='pending' || d.rescheduleRequestStatus==='pending') return {state:'hold',reason:'unfinished'};
    if (terminal.includes(d.status)) anchor=first(d,['cancelledAt','reviewedAt','updatedAt']);
    else if (['approved','completed','no_show','no-show'].includes(d.status)) {
      anchor=millis(d.endAt) ?? millis(d.date && `${d.date}T${d.endTime || '23:59'}:00+07:00`);
      if (anchor!==null && anchor>now) return {state:'hold',reason:'unfinished'};
    } else return {state:'hold',reason:'unfinished'};
  } else if (collection==='borrowProjects') {
    if(d.active!==false) return {state:'hold',reason:'unfinished'};
    anchor=first(d,['closedAt','updatedAt']);
  } else if (collection==='staffApplications' && d.status==='approved') {
    return staffDeadline({name:d.approvedPosition||'',code:d.approvedPositionCode||''},d,{},config,now);
  } else if (['staffApplications','organizationRepresentativeApplications','authEmailAccess'].includes(collection)) {
    if (!terminal.includes(d.status) && !(collection==='organizationRepresentativeApplications' && (d.revoked===true || d.active===false))) return {state:'hold',reason:'active-application'};
    if(collection==='organizationRepresentativeApplications' && !terminal.includes(d.status)) months=24;
    anchor=first(d,['revokedAt','reviewedAt','cancelledAt','updatedAt']);
  } else if (['budgetApprovalRequests','budgetMeetings','budgetMeetingPolls'].includes(collection)) {
    months=24;
    if(!['closed','completed',...terminal].includes(d.status) && !(collection==='budgetApprovalRequests' && d.status==='approved')) return {state:'hold',reason:'unfinished'};
    // Approval alone is not evidence that financial work has been closed.
    if(collection==='budgetApprovalRequests' && d.status==='approved' && !d.closedAt) return {state:'hold',reason:'closure-required'};
    anchor=first(d,['closedAt','completedAt','cancelledAt','reviewedAt']);
  } else if (collection.startsWith('site_')) {
    anchor=millis(/^\d{4}-\d{2}-\d{2}$/.test(id) ? `${id}T23:59:59+07:00` : null) ?? first(d,['date','createdAt']);
  } else return {state:'hold',reason:'no-policy'};
  if(anchor===null && millis(d.createdAt)!==null && millis(d.createdAt)>=millis(config.legacyStartedAt)) return {state:'hold',reason:'closure-date-required'};
  anchor ??= millis(config.legacyStartedAt);
  if(anchor===null) return {state:'hold',reason:'missing-release-date'};
  const deleteAt=addMonths(anchor,months);
  return {state:now>=deleteAt?'delete':'keep',reason:`retention-${months}-months`,anchor,deleteAt};
}

// Derived expiry ceilings let rules reject stale grants before the next daily sweep.
export function expiryCeiling(positions) {
  if(!positions.length)return new Date(0);
  const dates=positions.map(p=>millis(p.retentionExpiresAt));
  return dates.some(n=>n===null)?null:new Date(Math.max(...dates));
}
