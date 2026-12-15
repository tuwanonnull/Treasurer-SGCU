// Server actors are derived from verified authentication or a named scheduled job.
// Call inside the SAME transaction as the mutation; never catch an audit write failure.
export function appendAuditEvent(tx, db, { action, entityType, entityId, before = null, after = null, actor, source = 'server', operationId, reason = '' }, timestamp) {
  if (!actor?.uid) throw new Error('audit-actor-required');
  const ref = operationId ? db.collection('auditLogs').doc(operationId) : db.collection('auditLogs').doc();
  const keys = ['status','roomId','roomName','date','startTime','endTime','rejectionReason','projectName','budgetRoundId','budgetRoundYear','academicYear','organizationId','organizationName','estimatedExpense','approvedBy','approvalMethod','year','roundNo','deadline','deadlineTime','budgetCeiling','budgetGroupCeilings','approvedPosition','approvedPositionCode','reviewedNote','active','disabled','positionCode','allowedPages'];
  const pick = data => {
    if (data == null) return null;
    const result = Object.fromEntries(keys.filter(k => data[k] !== undefined).map(k => [k, data[k]]));
    if (entityType === 'staffProfile' && Array.isArray(data.positions)) result.positions = data.positions.map(p => Object.fromEntries(['name','code','academicYear','allowedPages','active','revoked'].filter(k => p[k] !== undefined).map(k => [k,p[k]])));
    return result;
  };
  tx.create(ref, {
    action, entityType, entityId, before: pick(before), after: pick(after),
    actorUid: actor.uid, actorEmail: actor.email || '', actorDisplayName: actor.displayName || '',
    actorRole: actor.role || 'member', source,
    metadata: { schemaVersion: 2, operationId: ref.id, ...(reason ? { reason } : {}) }, timestamp: timestamp()
  });
  return ref.id;
}

export function recordAutomaticMeetingApproval(tx, db, ref, before, reason, timestamp) {
  const actor = { uid: 'system:meeting-auto-approval', displayName: 'ระบบอนุมัติห้องประชุมอัตโนมัติ', role: 'system' };
  const patch = { status: 'approved', autoApprovedAt: timestamp(), autoApprovalReason: reason,
    approvedBy: actor.uid, approvedAt: timestamp(), approvalMethod: 'automatic',
    updatedByUid: actor.uid, statusChangedBy: actor.uid, statusChangedAt: timestamp(), updatedAt: timestamp() };
  patch.lastAuditEventId = appendAuditEvent(tx, db, {
    action: 'booking.auto_approved', entityType: 'meetingRoomBooking', entityId: ref.id,
    before, after: { ...before, ...patch }, actor, source: 'scheduler', reason
  }, timestamp);
  tx.update(ref, patch);
  return { ...before, ...patch };
}
