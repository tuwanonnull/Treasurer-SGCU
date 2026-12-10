/* Fixed per-page layout; each service is cut over independently. */
(() => {
 const config=typeof SGCU_APP_CONFIG==='object'?SGCU_APP_CONFIG:{};
 const paths={"borrowProjects": "services/borrowing/projects", "borrowAssetCatalog": "services/borrowing/assets", "borrowAssetRequests": "services/borrowing/requests", "borrowAssetStockReservations": "services/borrowing/stockReservations", "borrowAssetRequestCounters": "services/borrowing/counters", "meetingRooms": "services/rooms/catalog", "meetingRoomBookings": "services/rooms/bookings", "meetingRoomHolidays": "services/rooms/holidays", "budgetApprovalRequests": "services/budget/requests", "budgetApprovalSettings": "services/budget/settings", "budgetMeetings": "services/budget/meetings", "budgetMeetingPolls": "services/budget/polls"};
 const selected={...config.firestore?.serviceLayouts};
 const collection=key=>selected[paths[key]?.split('/')[1]]==='grouped-v1'?paths[key]:(config.firestore?.collections?.[key]||key);
 globalThis.sgcuServiceLayout={collection,grouped:cohort=>selected[cohort]==='grouped-v1',cacheKey:(cohort,key)=>selected[cohort]==='grouped-v1'?key+':'+cohort+'-grouped-v1':key};
 // Existing consumers also use the central collection configuration.
 if(config.firestore){config.firestore.collections ||= {};for(const key of Object.keys(paths))config.firestore.collections[key]=collection(key);}
})();
