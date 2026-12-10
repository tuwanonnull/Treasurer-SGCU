import assert from 'node:assert/strict';
export async function testSystemBrowser({page,db,rawDb}){
 await db.doc('appSettings/global').set({enabled:true,config:{cache:{ttlMs:720000}}});
 const config=await page.evaluate(async()=>{const r=window.sgcuRuntimeConfig;await r.loadRemoteConfig();return {collection:r.collection,ttl:SGCU_APP_CONFIG.cache.ttlMs};});
 assert.equal(config.collection,'system/configuration/settings');assert.equal(config.ttl,720000);
 await page.evaluate(async()=>{await window.sgcuVisitorCounter.syncDailyVisitorCount();await window.sgcuVisitorCounter.trackPageVisit('system-rehearsal');});
 assert((await db.doc('site_stats/visitors_all_time').get()).data().total>0);
 assert((await db.doc('site_stats/page_system-rehearsal').get()).data().total>0);
 assert.equal((await rawDb.collection('site_stats').get()).size,0);
 assert.equal((await rawDb.collection('appSettings').get()).size,0);
 assert((await db.collection('auditLogs').get()).size>0);
 assert.equal((await rawDb.collection('auditLogs').get()).size,0);
 return {systemRuntimeConfig:true,systemVisitorCounters:true,systemAudit:true};
}
