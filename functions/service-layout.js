export const SERVICE_PATHS={
 borrowProjects:'services/borrowing/projects',borrowAssetCatalog:'services/borrowing/assets',borrowAssetRequests:'services/borrowing/requests',borrowAssetStockReservations:'services/borrowing/stockReservations',borrowAssetRequestCounters:'services/borrowing/counters',
 meetingRooms:'services/rooms/catalog',meetingRoomBookings:'services/rooms/bookings',meetingRoomHolidays:'services/rooms/holidays',
 budgetApprovalRequests:'services/budget/requests',budgetApprovalSettings:'services/budget/settings',budgetMeetings:'services/budget/meetings',budgetMeetingPolls:'services/budget/polls'
};
export const serviceCohort=key=>SERVICE_PATHS[key]?.split('/')[1];
export const serviceRecordType=path=>Object.keys(SERVICE_PATHS).find(key=>path===SERVICE_PATHS[key]||path.startsWith(SERVICE_PATHS[key]+'/'))||path.split('/')[0];
export async function serviceCollections(db,tx,cohort){
 if(!['borrowing','rooms','budget'].includes(cohort))throw Error('Unknown service cohort');
 const snap=await tx.get(db.doc('system/migrations/layout/'+cohort));
 const marker=snap.exists?snap.data():{activeLayout:'legacy',writesPaused:false};
 if(!['legacy','grouped-v1'].includes(marker.activeLayout)||typeof marker.writesPaused!=='boolean'||marker.writesPaused)throw Object.assign(Error('กำลังย้ายข้อมูลบริการหรือสถานะไม่พร้อมใช้งาน'),{status:503});
 return Object.fromEntries(Object.entries(SERVICE_PATHS).filter(([key])=>serviceCohort(key)===cohort).map(([key,path])=>[key,marker.activeLayout==='grouped-v1'?path:key]));
}
