import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {SYSTEM_PATHS,SYSTEM_COHORTS,systemCohort,systemLogicalPath,systemDatabase} from '../../functions/system-layout.js';
import {pushErrorResponse} from '../../functions/push-http.js';
const source=readFileSync('web/js/core/app.system-layout.js','utf8');
for(const cohort of [null,...SYSTEM_COHORTS]){
 const config={firestore:{systemLayouts:cohort?{[cohort]:'grouped-v1'}:{},collections:{}}},ctx=vm.createContext({SGCU_APP_CONFIG:config});vm.runInContext(source,ctx);
 for(const [key,path]of Object.entries(SYSTEM_PATHS)){assert.equal(ctx.sgcuSystemLayout.collection(key),systemCohort(key)===cohort?path:key);assert.equal(systemLogicalPath(path+'/x'),key+'/x');}
 if(cohort){config.firestore.systemLayouts[cohort]='legacy';assert(ctx.sgcuSystemLayout.grouped(cohort));}
}
for(const value of [{activeLayout:'invalid',writesPaused:false},{activeLayout:'grouped-v1'},{activeLayout:'legacy',writesPaused:true}])await assert.rejects(systemDatabase({doc:()=>({get:async()=>({exists:true,data:()=>value})})}),{status:503});
assert.equal(pushErrorResponse({status:503}).status,503);
console.log('System paths: independent cohorts, legacy default, fixed client choice, invalid/frozen markers and retryable push maintenance passed.');
