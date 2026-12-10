import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {PEOPLE_PATHS,peopleLogicalPath,peopleDatabase} from '../../functions/people-layout.js';
const source=readFileSync('web/js/core/app.people-layout.js','utf8');
for(const identity of ['legacy','grouped-v1'])for(const personnel of ['legacy','grouped-v1']){
 const config={firestore:{peopleLayouts:{identity,personnel},collections:{}}};
 const ctx=vm.createContext({SGCU_APP_CONFIG:config});vm.runInContext(source,ctx);
 for(const [key,path]of Object.entries(PEOPLE_PATHS)){
  const expected=({identity,personnel})[path.split('/')[0]]==='grouped-v1'?path:key;
  assert.equal(ctx.sgcuPeopleLayout.collection(key),expected);assert.equal(config.firestore.collections[key],expected);
  assert.equal(peopleLogicalPath(path+'/example'),key+'/example');
 }
 config.firestore.peopleLayouts.identity=identity==='legacy'?'grouped-v1':'legacy';
 assert.equal(ctx.sgcuPeopleLayout.grouped('identity'),identity==='grouped-v1');
}
assert.equal(peopleLogicalPath('personnel/main/staffAccounts/u/assignments/p'),'staffAccounts/u/positions/p');
assert.equal(peopleLogicalPath('personnel/main/staffAccounts/u/legacyApplications/a'),'staffAccounts/u/applications/a');
for(const marker of [{activeLayout:'invalid',writesPaused:false},{activeLayout:'grouped-v1'},{activeLayout:'legacy',writesPaused:true}]){
 await assert.rejects(peopleDatabase({doc:()=>({get:async()=>({exists:true,data:()=>marker})})}),{status:503});
}
console.log('People layout: all four selections, client/server path agreement, child aliases, fixed page choice and malformed/frozen markers passed.');
