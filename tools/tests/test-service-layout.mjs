import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {SERVICE_PATHS,serviceCollections} from '../../functions/service-layout.js';
const source=readFileSync('web/js/core/app.service-layout.js','utf8');
for(const enabled of [[],['budget'],['borrowing','rooms','budget']]){
 const config={firestore:{serviceLayouts:Object.fromEntries(enabled.map(c=>[c,'grouped-v1'])),collections:{}}};
 const ctx=vm.createContext({SGCU_APP_CONFIG:config});vm.runInContext(source,ctx);
 for(const [key,path] of Object.entries(SERVICE_PATHS))assert.equal(ctx.sgcuServiceLayout.collection(key),enabled.includes(path.split('/')[1])?path:key);
 assert.equal(ctx.sgcuServiceLayout.collection('staffProfiles'),'staffProfiles');
 if(enabled.includes('rooms'))assert.notEqual(ctx.sgcuServiceLayout.cacheKey('rooms','bookings'),'bookings');
 config.firestore.serviceLayouts.budget='grouped-v1';assert.equal(ctx.sgcuServiceLayout.grouped('budget'),enabled.includes('budget'),'layout fixed at page load');
}
const db={doc:path=>({path})};
for(const cohort of ['borrowing','rooms','budget']){
 const absent={get:async()=>({exists:false})};const legacy=await serviceCollections(db,absent,cohort);for(const key of Object.keys(legacy))assert.equal(legacy[key],key);
 for(const marker of [{activeLayout:'broken',writesPaused:false},{activeLayout:'grouped-v1'},{activeLayout:'legacy',writesPaused:true}])await assert.rejects(serviceCollections(db,{get:async()=>({exists:true,data:()=>marker})},cohort),{status:503});
}
console.log('Service layout: three independently selected cohorts, legacy defaults, fixed page choice, cache scope and invalid/frozen server markers passed.');
