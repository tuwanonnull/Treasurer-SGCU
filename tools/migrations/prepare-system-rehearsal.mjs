import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {SYSTEM_PATHS,systemCohort} from '../../functions/system-layout.js';
import './prepare-people-rehearsal.mjs';
let rules=await readFile('.local/people-rehearsal/firestore.rules','utf8');
const source=await readFile('firestore.rules','utf8');
const blockAt=(text,match)=>{const start=match.index,open=start+match[0].length-1;let depth=1,end=open+1;for(;depth&&end<text.length;end++){if(text[end]==='{')depth++;if(text[end]==='}')depth--;}if(depth)throw Error('Unclosed match');return {start,end,block:text.slice(start,end)};};
let additions=`
    function systemLayout(cohort) {
      let p = /databases/$(database)/documents/system/migrations/layout/$(cohort);
      return exists(p) ? get(p).data.get('activeLayout', 'invalid') : 'legacy';
    }
    function systemWritable(cohort) {
      let p = /databases/$(database)/documents/system/migrations/layout/$(cohort);
      return !exists(p) || get(p).data.get('writesPaused', true) == false;
    }
`;
for(const [key,target]of Object.entries(SYSTEM_PATHS)){
 const pattern=new RegExp('    match /'+key+'/\\{[^}]+\\} \\{');
 const match=pattern.exec(rules),cohort=systemCohort(key);
 const gate=(text,layout)=>text.replace(/allow ([a-z, ]+): if ([\s\S]*?);/g,(_,methods,predicate)=>`allow ${methods}: if systemLayout('${cohort}') == '${layout}' && ${/write|create|update|delete/.test(methods)?`systemWritable('${cohort}') && `:''}(${predicate});`);
 if(key==='publicCache'){
  // Without an explicit cache marker preserve the earlier per-content/organization pilot.
  const cache=/    match \/(?:publicCache|system\/cache\/entries)\/\{[^}]+\} \{/g;
  const chunks=[...rules.matchAll(cache)].map(m=>blockAt(rules,m));
  for(const {start,end,block}of chunks.reverse())rules=rules.slice(0,start)+block.replace(/allow ([a-z, ]+): if ([\s\S]*?);/g,(_,methods,predicate)=>`allow ${methods}: if !exists(/databases/$(database)/documents/system/migrations/layout/cache) && (${predicate});`)+rules.slice(end);
  const original=blockAt(source,pattern.exec(source)).block;
  const guarded=original.replace(/allow ([a-z, ]+): if ([\s\S]*?);/g,(_,methods,predicate)=>`allow ${methods}: if peopleValid() && exists(/databases/$(database)/documents/system/migrations/layout/cache) && ${/write|create|update|delete/.test(methods)?'!contentPaused() && !organizationPaused() && ':''}(${predicate});`);
  additions+=gate(guarded,'legacy')+'\n'+gate(guarded.replace('/publicCache/','/'+target+'/'),'grouped-v1')+'\n';continue;
 }
 if(!match){additions+=`    match /${target}/{id} { allow read, write: if false; }\n`;continue;}
 const {start,end,block}=blockAt(rules,match);
 additions+=gate(block.replace('/'+key+'/','/'+target+'/'),'grouped-v1')+'\n';rules=rules.slice(0,start)+gate(block,'legacy')+rules.slice(end);
}
rules=rules.replace('    function signedIn() {',()=>additions+'\n    function signedIn() {');
// Cross-document constraints (including getAfter on unique counters) follow the selected path.
for(const [key,target]of Object.entries(SYSTEM_PATHS)){
 const prefix='/databases/$(database)/documents/'+key+'/';let offset=0,changes=[];
 while((offset=rules.indexOf(prefix,offset))!==-1){const start=offset;let end=offset+prefix.length;
  while(end<rules.length){if(rules.slice(end,end+2)==='$('){let depth=1;end+=2;while(depth&&end<rules.length){if(rules[end]==='(')depth++;if(rules[end]===')')depth--;end++;}}else{const part=/^[A-Za-z0-9_-]+/.exec(rules.slice(end));if(!part)break;end+=part[0].length;}if(rules[end]!=='/')break;end++;}
  const legacy=rules.slice(start,end);changes.push({start,end,text:`(systemLayout('${systemCohort(key)}') == 'grouped-v1' ? ${legacy.replace('/documents/'+key+'/', '/documents/'+target+'/')} : ${legacy})`});offset=end;
 }
 for(const c of changes.reverse())rules=rules.slice(0,c.start)+c.text+rules.slice(c.end);
}
await mkdir('.local/system-rehearsal',{recursive:true});await writeFile('.local/system-rehearsal/firestore.rules',rules);console.log('Prepared combined system rules; no deployment.');
