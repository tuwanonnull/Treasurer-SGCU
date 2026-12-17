import {readFile,writeFile,mkdir} from 'node:fs/promises';
import './prepare-system-rehearsal.mjs';
import {optimizePermissionRules} from './optimize-permission-rules.mjs';
import {optimizeCacheRules} from './optimize-cache-rules.mjs';
let rules=await readFile('.local/system-rehearsal/firestore.rules','utf8');
rules=rules.replace('    function signedIn() {',()=>`    function runtimeHasLayouts() {
      let p = /databases/$(database)/documents/system/migrations/control/runtime;
      return exists(p) && get(p).data.get('layouts', null) is map;
    }
    function runtimeLayout(cohort) {
      return get(/databases/$(database)/documents/system/migrations/control/runtime).data.layouts.get(cohort, 'invalid');
    }
    function runtimeWritable() {
      let p = /databases/$(database)/documents/system/migrations/control/runtime;
      return !exists(p) || (get(p).data.epoch is int && get(p).data.epoch > 0 && get(p).data.writesPaused == false);
    }
    function signedIn() {`);
for(const [name,cohort]of [['peopleLayout','cohort'],['systemLayout','cohort'],['serviceLayout','cohort'],['contentLayout',"'content'"],['organizationLayout',"'organizations'"]]){
 const pattern=new RegExp('(function '+name+'\\([^)]*\\) \\{[\\s\\S]*?return )([^;]+);');
 rules=rules.replace(pattern,(_,start,expression)=>start+`runtimeHasLayouts() ? runtimeLayout(${cohort}) : (${expression});`);
}
rules=rules.replace(/allow ([a-z, ]+): if ([\s\S]*?);/g,(_,methods,predicate)=>/write|create|update|delete/.test(methods)&&predicate.trim()!=='false'?`allow ${methods}: if runtimeWritable() && (${predicate});`:`allow ${methods}: if ${predicate};`);
rules=optimizePermissionRules(optimizeCacheRules(rules));
await mkdir('.local/cutover-rehearsal',{recursive:true});await writeFile('.local/cutover-rehearsal/firestore.rules',rules);console.log('Prepared globally paused cutover rules; no deployment.');
