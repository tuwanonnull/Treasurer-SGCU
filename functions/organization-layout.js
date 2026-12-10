// Read inside the caller's transaction so a layout switch invalidates its reads.
export async function organizationCollections(db, transaction) {
  const snapshot = await transaction.get(db.doc('system/migrations/layout/organizations'));
  const marker = snapshot.exists ? snapshot.data() : {activeLayout:'legacy', writesPaused:false};
  const layout = marker.activeLayout;
  if (!['legacy', 'grouped-v1'].includes(layout) || typeof marker.writesPaused !== 'boolean') {
    throw Object.assign(Error('สถานะการย้ายข้อมูลองค์กรไม่พร้อมใช้งาน'), {status:503});
  }
  if (marker.writesPaused) {
    throw Object.assign(Error('กำลังย้ายข้อมูลองค์กร กรุณาลองใหม่ภายหลัง'), {status:503});
  }
  return {
    representatives: layout === 'grouped-v1'
      ? 'organizations/main/representativeApplications'
      : 'organizationRepresentativeApplications'
  };
}
