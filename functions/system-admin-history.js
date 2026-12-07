const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const PAGE_SIZE = 20;
export async function readAdminHistory(caller, input, { db }) {
  if (Object.keys(input).some(key => !['action','cursor'].includes(key)) ||
      (input.cursor !== undefined && (typeof input.cursor !== 'string' || !/^[A-Za-z0-9_-]{1,1500}$/.test(input.cursor)))) fail(400, 'ตัวแบ่งหน้าประวัติไม่ถูกต้อง');
  return db.runTransaction(async tx => {
    const registry = await tx.get(db.collection('systemAccess').doc('administrators'));
    if (!registry.data()?.members?.some(member => member.uid === caller.uid && member.email === caller.email.toLowerCase())) fail(403, 'เฉพาะแอดมินระบบ');
    // The snapshot cursor preserves nanosecond precision and the document-ID tie breaker.
    let query = db.collection('systemAdminAudit').orderBy('at', 'desc');
    if (input.cursor) {
      const cursor = await tx.get(db.collection('systemAdminAudit').doc(input.cursor));
      if (!cursor.exists || !cursor.data()?.at) fail(400, 'ไม่พบหน้าประวัติ กรุณารีเฟรชประวัติ');
      query = query.startAfter(cursor);
    }
    const snapshot = await tx.get(query.limit(PAGE_SIZE + 1));
    const documents = snapshot.docs.slice(0, PAGE_SIZE);
    return {
      events: documents.map(document => {
        const data = document.data();
        return { id:document.id, action:data.action || 'unknown', actorEmail:data.actorEmail || '',
          targetEmail:data.targetEmail || '', at:data.at?.toDate?.().toISOString() || null };
      }),
      nextCursor: snapshot.docs.length > PAGE_SIZE ? documents.at(-1).id : null
    };
  });
}
