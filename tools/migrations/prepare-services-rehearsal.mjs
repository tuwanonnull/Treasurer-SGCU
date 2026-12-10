import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {SERVICE_PATHS,serviceCohort} from '../../functions/service-layout.js';
import './prepare-organization-rehearsal.mjs';
// Run with --with-content to retain the combined content/organization gates.
let rules=await readFile(process.argv.includes('--with-content')?'.local/combined-rehearsal/firestore.rules':'.local/organization-rehearsal/firestore.rules','utf8');
let additions=`
    function serviceLayout(cohort) {
      let p = /databases/$(database)/documents/system/migrations/layout/$(cohort);
      return exists(p) ? get(p).data.get('activeLayout', 'invalid') : 'legacy';
    }
    function serviceWritable(cohort) {
      let p = /databases/$(database)/documents/system/migrations/layout/$(cohort);
      return !exists(p) || get(p).data.get('writesPaused', true) == false;
    }
`;
for(const [source,target] of Object.entries(SERVICE_PATHS)){
 const match=new RegExp('    match /'+source+'/\\{[^}]+\\} \\{').exec(rules);
 if(!match)throw Error('Missing source block '+source);
 const start=match.index,open=start+match[0].length-1;let depth=1,end=open+1;
 for(;depth&&end<rules.length;end++){if(rules[end]==='{')depth++;if(rules[end]==='}')depth--;}
 if(depth)throw Error('Unclosed rules block');
 const block=rules.slice(start,end),cohort=serviceCohort(source);
 const gate=(text,layout)=>text.replace(/allow ([a-z, ]+): if ([\s\S]*?);/g,(_,methods,predicate)=>`allow ${methods}: if serviceLayout('${cohort}') == '${layout}' && ${/create|update|delete|write/.test(methods)?`serviceWritable('${cohort}') && `:''}(${predicate});`);
 additions+=gate(block.replace('/'+source+'/', '/'+target+'/'),'grouped-v1')+'\n';
 rules=rules.slice(0,start)+gate(block,'legacy')+rules.slice(end);
}
rules=rules.replace('    function signedIn() {',()=>additions+'\n    function signedIn() {');
// Cross-document authorization must follow the active cohort, including poll children.
for(const [source,target] of Object.entries(SERVICE_PATHS)){
 const pattern=new RegExp('/databases/\\$\\(database\\)/documents/'+source+'/(?:\\$\\([^)]*\\)|[A-Za-z0-9_-]+)(?:/(?:\\$\\([^)]*\\)|[A-Za-z0-9_-]+))*','g');
 rules=rules.replace(pattern,legacy=>`(serviceLayout('${serviceCohort(source)}') == 'grouped-v1' ? ${legacy.replace('/documents/'+source+'/', '/documents/'+target+'/')} : ${legacy})`);
}
await mkdir('.local/services-rehearsal',{recursive:true});
await writeFile('.local/services-rehearsal/firestore.rules',rules);
console.log('Prepared service-cohort rules with active references and freeze gates; no deployment.');
