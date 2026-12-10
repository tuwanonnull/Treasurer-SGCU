import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync('web/js/features/staff/app.staff-access.parts/organization-events.js.inc','utf8');
const start=source.indexOf('        const dialogActorUid =');
const code=source.slice(start,source.indexOf('        return;',start));
for(const scenario of ['active','closed','account-changed','replaced']){
 let resolve,uid='head',visible=true,opened=0;
 const target={isConnected:true,classList:{remove(){},add(){}}};
 const context={id:'application',action:'approve',nextValue:'approved',target,readCurrentUser:()=>({uid}),updateOrgRepresentativeStatus:()=>new Promise(r=>{resolve=r;}),approvalDetailModalEl:{classList:{contains:()=>visible}},approvalDetailBodyEl:{querySelector:()=>({dataset:{organizationKey:'club'}}),getAttribute:()=> 'application'},currentOrgRepresentativeOrganizations:[{key:'club',applications:[{id:'application'}]}],openOrgRepresentativeOrganizationModal:()=>{opened++;}};
 vm.runInNewContext(code,context);
 if(scenario==='closed')visible=false;
 if(scenario==='account-changed')uid='other';
 if(scenario==='replaced')target.isConnected=false;
 resolve(true);await new Promise(r=>setImmediate(r));assert.equal(opened,scenario==='active'?1:0,scenario);
}
console.log('Representative dialog: delayed approval only refreshes the same open dialog for the same account; closed/replaced/account-changed responses ignored.');
