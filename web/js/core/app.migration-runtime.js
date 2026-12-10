/* Fixed per page; Firebase SDK paths remain selected by the layout helpers. */
(()=>{
 const epoch=String(globalThis.SGCU_APP_CONFIG?.firestore?.layoutEpoch ?? 0);
 globalThis.sgcuMigrationFetch=(input,init={})=>{
  const headers=new Headers(init.headers||{});headers.set('X-SGCU-Layout-Epoch',epoch);
  return fetch(input,{...init,headers});
 };
})();
