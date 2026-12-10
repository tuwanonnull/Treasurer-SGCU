import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {PEOPLE_PATHS,peopleCohort} from '../../functions/people-layout.js';
import './prepare-services-rehearsal.mjs';
let rules=await readFile('.local/services-rehearsal/firestore.rules','utf8');
// Every profile consumer is gated by hasStaffProfile(), which checks signedIn().
// Avoid recursively checking the full email/grant policy for each profile field read.
rules=rules.replace('/documents/staffProfiles/$(userEmail())','/documents/staffProfiles/$(rawAuthEmail())');
rules=rules.replace('signedIn() && exists(staffProfilePath())', 'exists(staffProfilePath()) && signedIn()');
rules=rules.replace(/!systemAdminsInitialized\(\) && userEmail\(\) in (\[[\s\S]*?\])/, 'rawAuthEmail() in $1 && !systemAdminsInitialized() && signedIn()');
// Reuse the existing profile predicates, evaluating the document once per role check.
rules=rules.replace(/    function isStaff\(\) \{[\s\S]*?\n    \}/, `    function isStaff() {
      return isBootstrapHeadStaff() || (hasStaffProfile() && profileIsStaff(staffProfile()));
    }`);
rules=rules.replace(/    function isHeadStaff\(\) \{[\s\S]*?\n    \}/, `    function activeHeadProfile(profile) {
      return (profile.get("retentionHeadExpiresAt", null) == null || profile.retentionHeadExpiresAt > request.time) && profileIsHeadStaff(profile);
    }
    function isHeadStaff() {
      return isBootstrapHeadStaff() || (hasStaffProfile() && activeHeadProfile(staffProfile()));
    }`);
let additions=`
    function peopleLayout(cohort) {
      let p = /databases/$(database)/documents/system/migrations/layout/$(cohort);
      return exists(p) ? get(p).data.get('activeLayout', 'invalid') : 'legacy';
    }
    function peopleWritable(cohort) {
      let p = /databases/$(database)/documents/system/migrations/layout/$(cohort);
      return !exists(p) || get(p).data.get('writesPaused', true) == false;
    }
    function peopleValid() {
      return peopleLayout('identity') in ['legacy','grouped-v1'] && peopleLayout('personnel') in ['legacy','grouped-v1'];
    }
`;
for(const [source,target]of Object.entries(PEOPLE_PATHS)){
 const match=new RegExp('    match /'+source+'/\\{[^}]+\\} \\{').exec(rules);
 if(!match){if(!['systemAdminInvitations','projectSystemAdmins'].includes(source))throw Error('Missing rules '+source);additions+=`\n    match /${target}/{id} { allow read, write: if false; }\n`;continue;}
 const start=match.index,open=start+match[0].length-1;let depth=1,end=open+1;
 for(;depth&&end<rules.length;end++){if(rules[end]==='{')depth++;if(rules[end]==='}')depth--;}
 if(depth)throw Error('Unclosed rules');
 const block=rules.slice(start,end),cohort=peopleCohort(source);
 const gate=(text,layout)=>text.replace(/allow ([a-z, ]+): if ([\s\S]*?);/g,(_,methods,predicate)=>`allow ${methods}: if peopleLayout('${cohort}') == '${layout}' && ${/create|update|delete|write/.test(methods)?`peopleWritable('${cohort}') && `:''}(${predicate});`);
 let grouped=block.replace('/'+source+'/', '/'+target+'/');if(source==='staffAccounts')grouped=grouped.replace('match /positions/','match /assignments/').replace('match /applications/','match /legacyApplications/');
 additions+=gate(grouped,'grouped-v1')+'\n';rules=rules.slice(0,start)+gate(block,'legacy')+rules.slice(end);
}
rules=rules.replace('    function signedIn() {',()=>additions+'\n    function signedIn() {');
// Check marker validity once at the permission boundary, not repeatedly inside nested auth helpers.
rules=rules.replace(/allow ([a-z, ]+): if ([\s\S]*?);/g,(_,methods,predicate)=>predicate.trim()==='false'?`allow ${methods}: if false;`:`allow ${methods}: if peopleValid() && (${predicate});`);
// Parse nested $(userEmail()) expressions, not just a single closing parenthesis.
for(const [source,target]of Object.entries(PEOPLE_PATHS)){
 const prefix='/databases/$(database)/documents/'+source+'/';let offset=0,changes=[];
 while((offset=rules.indexOf(prefix,offset))!==-1){const start=offset;let end=offset+prefix.length;
  while(end<rules.length){
   if(rules.slice(end,end+2)==='$('){let depth=1;end+=2;while(depth&&end<rules.length){if(rules[end]==='(')depth++;if(rules[end]===')')depth--;end++;}}
   else{const part=/^[A-Za-z0-9_-]+/.exec(rules.slice(end));if(!part)break;end+=part[0].length;}
   if(rules[end]!=='/')break;end++;
  }
  const legacy=rules.slice(start,end);changes.push({start,end,text:`(peopleLayout('${peopleCohort(source)}') == 'grouped-v1' ? ${legacy.replace('/documents/'+source+'/', '/documents/'+target+'/')} : ${legacy})`});offset=end;
 }
 for(const c of changes.reverse())rules=rules.slice(0,c.start)+c.text+rules.slice(c.end);
}
await mkdir('.local/people-rehearsal',{recursive:true});await writeFile('.local/people-rehearsal/firestore.rules',rules);
console.log('Prepared combined identity/personnel rules; no deployment.');
