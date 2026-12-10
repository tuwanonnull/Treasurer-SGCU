import {readFile,mkdir,writeFile} from 'node:fs/promises';
// Isolated rehearsal: retain each source permission predicate and add cutover gates.
const combined=process.argv.includes('--with-content');
if(combined)await import('./prepare-content-rehearsal.mjs');
let rules=await readFile(combined?'.local/content-rehearsal/firestore.rules':'firestore.rules','utf8');
const mappings={organizationCatalog:'catalog',orgStructureMembers:'chartMembers',organizationRepresentativeApplications:'representativeApplications'};
let additions=`
    function organizationLayout() {
      let p = /databases/$(database)/documents/system/migrations/layout/organizations;
      return exists(p) ? get(p).data.get('activeLayout', 'legacy') : 'legacy';
    }
    function organizationPaused() {
      let p = /databases/$(database)/documents/system/migrations/layout/organizations;
      return exists(p) && get(p).data.get('writesPaused', false);
    }
`;
for(const [source,target] of Object.entries(mappings)) {
  const start=rules.indexOf(`    match /${source}/`);
  const end=rules.indexOf('\n    }',start)+6;
  if(start<0||end<6)throw Error('Source block missing: '+source);
  const block=rules.slice(start,end);
  const gate=(text,layout)=>text.replace(/allow ([a-z, ]+): if ([\s\S]*?);/g,(_,methods,predicate)=>{
    const writing=/create|update|delete|write/.test(methods);
    return `allow ${methods}: if organizationLayout() == '${layout}' && ${writing?'!organizationPaused() && ':''}(${predicate});`;
  });
  additions+=gate(block.replace(`/${source}/`,`/organizations/main/${target}/`),'grouped-v1')+'\n';
  rules=rules.slice(0,start)+gate(block,'legacy')+rules.slice(end);
}
const cachePattern=/    match \/publicCache\/\{cacheId\} \{[\s\S]*?\n    \}/;
if(!cachePattern.test(rules))throw Error('Cache block missing');
// Preserve prior cohort gates: replacing this with a fresh broad cache rule
// would reopen legacy content caches after that cohort had switched.
rules=rules.replace(cachePattern,block=>block.replace(/allow ([a-z, ]+): if ([\s\S]*?);/g,(_,methods,predicate)=>{
  const writing=/create|update|delete|write/.test(methods);
  return `allow ${methods}: if (${predicate}) && (!(cacheId in ['organizationCatalog', 'orgStructure']) || (organizationLayout() == 'legacy'${writing?' && !organizationPaused()':''}));`;
}));
additions+=`    match /system/cache/entries/{cacheId} {
      allow read: if cacheId in ['organizationCatalog', 'orgStructure'] && organizationLayout() == 'grouped-v1';
      allow write: if cacheId in ['organizationCatalog', 'orgStructure'] && organizationLayout() == 'grouped-v1' && !organizationPaused() && isStaff();
    }
`;
rules=rules.replace('    function signedIn() {',additions+'\n    function signedIn() {');
const directory=combined?'.local/combined-rehearsal':'.local/organization-rehearsal';
await mkdir(directory,{recursive:true});
await writeFile(directory+'/firestore.rules',rules);
console.log(`Prepared ${combined?'combined content and organization':'organization'} rehearsal rules; no deployment`);
