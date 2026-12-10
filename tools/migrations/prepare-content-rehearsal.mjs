import {readFile,mkdir,writeFile} from 'node:fs/promises';
// Generated rules are rehearsal-only. firebase.json still uses the unchanged production rules.
let rules=await readFile('firestore.rules','utf8');
const helpers=`
    function contentLayout() {
      let p = /databases/$(database)/documents/system/migrations/layout/content;
      return exists(p) ? get(p).data.get('activeLayout', 'legacy') : 'legacy';
    }
    function contentPaused() {
      let p = /databases/$(database)/documents/system/migrations/layout/content;
      return exists(p) && get(p).data.get('writesPaused', false);
    }
    match /content/main/news/{id} {
      allow read: if contentLayout() == 'grouped-v1' && (resource.data.status == 'published' || isStaff());
      allow write: if contentLayout() == 'grouped-v1' && !contentPaused() && isStaff();
    }
    match /content/main/documents/{id} {
      allow read: if contentLayout() == 'grouped-v1' && (resource.data.status == 'published' || isStaff());
      allow write: if contentLayout() == 'grouped-v1' && !contentPaused() && isStaff();
    }
    match /system/cache/entries/{id} {
      allow read: if id in ['news', 'downloads'] && contentLayout() == 'grouped-v1';
      allow write: if id in ['news', 'downloads'] && contentLayout() == 'grouped-v1' && !contentPaused() && isStaff();
    }
`;
for(const collection of ['newsItems','downloadDocuments']) {
  const pattern=new RegExp(`    match /${collection}/\\{[^}]+\\} \\{[\\s\\S]*?\n    \\}`);
  if(!pattern.test(rules))throw Error('Source rules block missing');
  rules=rules.replace(pattern,`    match /${collection}/{id} {
      allow read: if contentLayout() == 'legacy' && (resource.data.status == 'published' || isStaff());
      allow write: if contentLayout() == 'legacy' && !contentPaused() && isStaff();
    }`);
}
const cache=/    match \/publicCache\/\{cacheId\} \{[\s\S]*?\n    \}/;
if(!cache.test(rules))throw Error('Cache block missing');
rules=rules.replace(cache,`    match /publicCache/{cacheId} {
      allow read: if !(cacheId in ['news', 'downloads']) || contentLayout() == 'legacy';
      allow write: if isStaff() && (!(cacheId in ['news', 'downloads']) || (contentLayout() == 'legacy' && !contentPaused()));
    }`);
rules=rules.replace('    function signedIn() {',helpers+'\n    function signedIn() {');
await mkdir('.local/content-rehearsal',{recursive:true});
await writeFile('.local/content-rehearsal/firestore.rules',rules);
console.log('Prepared isolated content rehearsal rules; no deployment');
