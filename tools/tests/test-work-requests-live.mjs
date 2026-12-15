import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const events=new Map(),subscriptions=[],nodes=new Map();
const node=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',dataset:{},querySelector:s=>node(id+s)});return nodes.get(id);};
let displayed=[],hasStaff=false;
const firestore={startAfter:doc=>({cursor:doc.id}),db:{},doc:(_,collection,id)=>({collection,id}),collection:(_,name)=>name,where:(field,op,value)=>({field,op,value}),limit:n=>({limit:n}),query:(collection,...constraints)=>({collection,constraints}),onSnapshot:(query,success,failure)=>{const s={query,success,failure,stopped:false};subscriptions.push(s);return()=>s.stopped=true;}};
let admin = true, counts = new Map();
const window={sgcuSystemAdminAccess:{isAdmin:()=>admin},sgcuSetStaffMenuCounts:value=>{counts=value;},sgcuFirestore:firestore,sgcuWork:{setLiveState:(rows,staff)=>{displayed=rows;hasStaff=staff;}},addEventListener:(n,f)=>events.set(n,f)};
const context={window,document:{getElementById:node,querySelectorAll:()=>[],addEventListener:()=>{}},Intl,Date,console,SGCU_APP_CONFIG:{documents:{signersByAcademicYear:{2568:{approvalMeetingBody:'สภานิสิต'},2569:{approvalMeetingBody:'คณะกรรมการบริหารสโมสรนิสิตจุฬาลงกรณ์มหาวิทยาลัย'}}}}};
vm.runInNewContext(await readFile(new URL('../../web/js/core/app.live-pages.js',import.meta.url),'utf8'),context);
vm.runInNewContext(await readFile(new URL('../../web/js/features/account-work/app.account-work-data.js',import.meta.url),'utf8'),context);
const auth=detail=>events.get('sgcu:staff-auth-updated')({detail});
const pages=['budget-approval-staff','borrow-assets-staff','meeting-room-staff','staff-temporary-access-staff','org-representative-approval-staff','staff-approval'];
window.sgcuFirestore=null;
auth({isAuthenticated:true,email:'1234567890@alumni.chula.ac.th',hasStaff:true,isHeadStaff:true,allowedPages:pages});
assert.equal(subscriptions.length,0);
window.sgcuFirestore=firestore;
events.get('sgcu:firestore-ready')();
assert.equal(subscriptions.length,12);
auth({isAuthenticated:true,email:'1234567890@alumni.chula.ac.th',hasStaff:true,isHeadStaff:true,allowedPages:['dashboard-staff',...pages.slice().reverse()]});
assert.equal(subscriptions.length,12,'Unrelated grants and reordered pages must not reopen queues');
events.get('pagehide')();
assert.ok(subscriptions.every(s=>s.stopped));
events.get('pageshow')({persisted:true});
assert.equal(subscriptions.filter(s=>!s.stopped).length,12);
const sub=(collection,mode)=>subscriptions.find(s=>!s.stopped && s.query.collection===collection && (mode==='normal' ? s.query.id || s.query.constraints?.some(c=>c.field && c.field!=='status') : !s.query.id && !s.query.constraints?.some(c=>c.field && c.field!=='status')));
const doc=(id,data)=>({id,data:()=>data});
const feed=(collection,mode,data)=>sub(collection,mode).success({size:1,docs:[doc('test',data)]});
const row=(service,mode)=>displayed.find(r=>r.service===service && r.mode===mode);
const wait='รอการดำเนินการจากผู้เกี่ยวข้อง';
assert.equal(sub('staffApplications','normal'),undefined);
for (const status of ['pending','approved','rejected']) {
 feed('staffApplications','staff',{status,requestType:'staff_application',applicantName:'Applicant',requestedPosition:'Treasurer'});
 assert.equal(row('staff','staff')?.next || null,status==='pending'?'รอพิจารณาคำขอสมัครสตาฟ':null);
 if(status==='pending') { assert.equal(row('staff','staff').org,'Treasurer'); assert.equal(window.sgcuWorkAction(row('staff','staff')).page,'staff-approval'); }
}

assert.equal(sub('budgetApprovalRequests','normal').query.constraints[0].value,'1234567890@student.chula.ac.th');
assert.equal(sub('authEmailAccess','normal').query.id,'1234567890@alumni.chula.ac.th');
assert.equal(sub('organizationRepresentativeApplications','normal'),undefined);
for(const [service,collection,cases] of [
 ['budget','budgetApprovalRequests',[['pending',wait,'รอพิจารณาคำขอ'],['reviewing',wait,'อยู่ระหว่างการพิจารณา'],['approved','จัดแก้เอกสารตามมติที่ประชุม เตรียมเข้าที่ประชุมสภา',null],['rejected',null,null],['cancelled',null,null]]],
 ['borrow','borrowAssetRequests',[['pending',wait,'รอพิจารณาคำขอ'],['approved','รับพัสดุตามวันและเวลาที่กำหนด','รอส่งมอบพัสดุ'],['received','คืนพัสดุตามวันและเวลาที่กำหนด','รอรับคืนพัสดุ'],['returned',null,null],['rejected',null,null],['cancelled',null,null]]],
 ['meeting','meetingRoomBookings',[['pending',wait,'รอพิจารณาคำขอ'],['approved','เข้าใช้ห้องตามวันและเวลาที่ได้รับอนุมัติ',null],['cancel_requested',wait,'รอพิจารณาคำขอยกเลิก'],['reschedule_requested',wait,'รอพิจารณาคำขอเปลี่ยนแปลง'],['rejected',null,null],['no_show',null,null],['cancelled',null,null]]]
]) {
 for(const [status,normal,staff] of cases) for(const mode of ['normal','staff']) {
  feed(collection,mode,{status,budgetRoundYear:2568,projectName:'Project',date:'2099-01-01',endTime:'12:00',staffNote:'Keep this separate'});
  const expected=mode==='normal'?normal:staff;
  assert.equal(row(service,mode)?.next || null,expected,`${service}/${status}/${mode}`);
  if(expected)assert.equal(row(service,mode).note,'Keep this separate');
 }
}
// Pending borrow requests expire only after the return day in Bangkok, in both modes.
const bangkokDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'});
const today=bangkokDay.format(new Date());
const yesterday=bangkokDay.format(new Date(Date.parse(`${today}T00:00:00+07:00`)-86400000));
for(const mode of ['normal','staff']) {
 for(const returnDate of [yesterday,today,'2099-01-01','',undefined,'invalid']) {
  feed('borrowAssetRequests',mode,{status:'pending',pickupDate:yesterday,returnDate});
  assert.equal(!!row('borrow',mode),returnDate!==yesterday,`pending borrow/${mode}/${returnDate}`);
 }
 for(const status of ['approved','received']) {
  feed('borrowAssetRequests',mode,{status,pickupDate:yesterday,returnDate:yesterday});
  assert.ok(row('borrow',mode),`overdue ${status} borrow remains active for ${mode}`);
 }
}
feed('budgetApprovalRequests','normal',{status:'approved',budgetRoundYear:2569});assert.match(row('budget','normal').next,/ส่งเข้ากองกิจ$/);assert.equal(row('budget','normal').bucket,'action');
feed('budgetApprovalRequests','normal',{status:'approved',budgetRoundYear:2026});assert.match(row('budget','normal').next,/ส่งเข้ากองกิจ$/);
feed('budgetApprovalRequests','normal',{status:'approved'});assert.match(row('budget','normal').next,/ตรวจสอบช่องทาง/);
feed('meetingRoomBookings','normal',{status:'approved',date:'2020-01-01',endTime:'12:00'});assert.equal(row('meeting','normal'),undefined);
feed('meetingRoomBookings','staff',{status:'pending',date:'2020-01-01',endTime:'12:00'});assert.equal(row('meeting','staff'),undefined);
feed('meetingRoomBookings','normal',{status:'pending',roomId:'opaque',purpose:'ประชุม'});assert.equal(row('meeting','normal').requestNo,'');
subscriptions.find(s=>!s.stopped && s.query==='meetingRooms').success({docs:[doc('opaque',{name:'ชื่อห้องจากทะเบียน'})]});assert.equal(row('meeting','normal').title,'ชื่อห้องจากทะเบียน');
const now=Date.now(),active={status:'approved',active:true,startsAt:new Date(now-86400000)};
for(const [data,normal,staff] of [
 [{status:'pending'},wait,'รอพิจารณาคำขอ'],
 [{...active,startsAt:new Date(now+86400000),endsAt:new Date(now+20*86400000)},'รอถึงกำหนดเริ่มใช้งานสิทธิ์',null],
 [{...active,endsAt:new Date(now+20*86400000)},'ใช้งานได้ตามระยะเวลาที่ได้รับอนุมัติ',null],
 [{...active,endsAt:new Date(now+2*86400000)},'สิทธิ์กำลังจะหมดอายุ',null],
 [{status:'rejected'},null,null],[{...active,active:false},null,null],[{...active,endsAt:new Date(now-1000)},null,null]
]) {
 sub('authEmailAccess','normal').success({id:'self',exists:()=>true,data:()=>data});feed('authEmailAccess','staff',data);
 assert.equal(row('temporary','normal')?.next || null,normal);assert.equal(row('temporary','staff')?.next || null,staff);
}
for(const status of ['pending','approved','rejected']) {feed('organizationRepresentativeApplications','staff',{status,requestType:'organization_representative',applicant:{displayName:'Person'},organization:{organizationName:'Club'}});assert.equal(row('representative','staff')?.next || null,status==='pending'?'รอพิจารณาคำขอเป็นตัวแทนองค์กร':null);}
feed('organizationRepresentativeApplications','staff',{status:'pending',requestType:'staff_application'});assert.equal(row('representative','staff'),undefined);
// Action targets preserve opaque IDs and use the same live staff permissions as queues.
for (const [service,collection] of [['budget','budgetApprovalRequests'],['borrow','borrowAssetRequests'],['meeting','meetingRoomBookings']]) {
 feed(collection,'staff',{status:'pending',date:'2099-01-01'});
 const item=row(service,'staff');
 assert.equal(item.recordId,'test');
 assert.equal(window.sgcuWorkAction(item).page,pages[['budget','borrow','meeting'].indexOf(service)]);
}
feed('budgetApprovalRequests','normal',{status:'approved'});
assert.equal(window.sgcuWorkAction(row('budget','normal')).page,'budget-approval-request');
assert.equal(window.sgcuWorkAction({service:'unknown',recordId:'x',mode:'normal'}),null);
// Staff queues denied by access rules stay empty; unrelated failures remain visible.
for(const [service,collection,label,requestType] of [
 ['budget','budgetApprovalRequests','งบประมาณ',undefined],
 ['staff','staffApplications','สตาฟและคำขอ','staff_application'],
 ['representative','organizationRepresentativeApplications','ตัวแทนองค์กร','organization_representative'],
 ['meeting','meetingRoomBookings','ห้องประชุม',undefined],
 ['temporary','authEmailAccess','สิทธิ์ชั่วคราว',undefined]
]) {
 feed(collection,'staff',{status:'pending',requestType,date:'2099-01-01'});
 assert.ok(row(service,'staff'));
 sub(collection,'staff').failure({code:'permission-denied'});
 assert.equal(row(service,'staff'),undefined);
 assert.ok(!node('live-work-status').textContent.includes(`${label} (สตาฟ):`));
 sub(collection,'staff').failure({code:'unavailable'});
 assert.ok(node('live-work-status').textContent.includes(`${label} (สตาฟ): โหลดไม่สำเร็จ (unavailable)`));
 sub(collection,'staff').failure({code:'permission-denied'});
 assert.ok(!node('live-work-status').textContent.includes(`${label} (สตาฟ):`));
}
feed('meetingRoomBookings','staff',{status:'pending',date:'2099-01-01'});
const savedActionRow=row('meeting','staff');
const old=sub('budgetApprovalRequests','normal');const start=subscriptions.length;
const first=Array.from({length:300},(_,i)=>doc(String(i).padStart(3,'0'),{status:'pending'}));
old.success({docs:first});
const nextPage=()=>subscriptions.find(s=>!s.stopped && s.query.constraints?.some(c=>c.cursor));
const tail=nextPage();
assert.equal(tail.query.constraints.at(-2).cursor,'299');
tail.success({docs:[doc('last',{status:'approved'})]});
const personalBudget=()=>displayed.filter(r=>r.service==='budget' && r.mode==='normal');
assert.equal(personalBudget().length,301);
assert.equal(personalBudget().at(-1).bucket,'action');
old.success({docs:[doc('!new',{status:'pending'}),...first.slice(0,299)]});
assert.ok(tail.stopped);
nextPage().success({docs:[first.at(-1),doc('last',{status:'approved'})]});
tail.success({docs:[]});
assert.equal(new Set(personalBudget().map(r=>r.recordId)).size,302);
old.success({docs:first.slice(0,299)});
assert.equal(personalBudget().length,299);
assert.equal(nextPage(),undefined);
auth({isAuthenticated:true,email:'other@example.com',hasStaff:true,isHeadStaff:false,allowedPages:pages});assert.ok(subscriptions.slice(0,start).every(s=>s.stopped));assert.equal(displayed.length,0);
old.success({size:1,docs:[doc('stale',{status:'pending'})]});assert.equal(displayed.length,0);
assert.equal(window.sgcuWorkAction({service:'temporary',recordId:'x',mode:'staff'}),null);
assert.equal(sub('staffApplications','staff'),undefined);assert.equal(sub('authEmailAccess','staff'),undefined);assert.equal(sub('organizationRepresentativeApplications','staff'),undefined);
sub('budgetApprovalRequests','normal').failure({code:'permission-denied'});assert.match(node('live-work-status').textContent,/ไม่มีสิทธิ์/);
feed('borrowAssetRequests','staff',{status:'pending',academicYear:'2569'});
sub('borrowAssetRequests','staff').failure({code:'permission-denied'});
assert.equal(row('borrow','staff'),undefined);
assert.doesNotMatch(node('live-work-status').textContent,/พัสดุ \(สตาฟ\)/);
sub('borrowAssetRequests','staff').failure({code:'unavailable'});
assert.match(node('live-work-status').textContent,/พัสดุ \(สตาฟ\): โหลดไม่สำเร็จ \(unavailable\)/);
sub('borrowAssetRequests','normal').failure({code:'permission-denied'});
assert.match(node('live-work-status').textContent,/พัสดุ \(ของฉัน\): ไม่มีสิทธิ์อ่านข้อมูล/);
// Readable queues must not badge work outside the user's annual write grants.
admin = false;
auth({isAuthenticated:true,email:'reviewer@example.com',hasStaff:true,isHeadStaff:true,allowedPages:pages});
const profileSub = subscriptions.find(s=>!s.stopped && s.query.collection==='staffProfiles');
const profile = {budgetAcademicYears:['2569'],borrowAcademicYears:['2569'],headAcademicYears:['2569'],positions:[{name:'เหรัญญิก',academicYear:'2569'}]};
const grant = value => profileSub.success({exists:()=>true,data:()=>value});
feed('budgetApprovalRequests','staff',{status:'pending',academicYear:'2569'});
assert.equal(counts.get('budget-approval-staff'),0,'No badges before permissions load');
grant(profile);
assert.equal(counts.get('budget-approval-staff'),1,'Matching annual write grant enables badge');
const authorizedRow = row('budget','staff');
feed('budgetApprovalRequests','staff',{status:'pending',academicYear:'2568'});
assert.equal(counts.get('budget-approval-staff'),0,'Read access to another year does not grant action');
feed('budgetApprovalRequests','staff',{status:'pending',budgetRoundYear:'2569',academicYear:'2568'});
assert.equal(counts.get('budget-approval-staff'),0,'Conflicting years fail closed');
feed('borrowAssetRequests','staff',{status:'approved',pickupDate:'2026-05-31',academicYear:'2569'});
assert.equal(counts.get('borrow-assets-staff'),0,'Non-project borrow uses pickup academic year');
feed('borrowAssetRequests','staff',{status:'approved',pickupDate:'2026-06-01'});
assert.equal(counts.get('borrow-assets-staff'),1);
feed('staffApplications','staff',{status:'pending',academicYear:'2568'});
feed('organizationRepresentativeApplications','staff',{status:'pending',requestType:'organization_representative',academicYear:'2568'});
assert.equal(counts.get('staff-approval'),0);
assert.equal(counts.get('org-representative-approval-staff'),0);
feed('budgetApprovalRequests','staff',{status:'pending',academicYear:'2569'});
grant({...profile,budgetAcademicYears:[]});
assert.equal(counts.get('budget-approval-staff'),0,'Revoked grants clear existing queues without reauthentication');
assert.equal(window.sgcuWorkAction(authorizedRow),null,'Stale detail action loses authority too');
grant({...profile,retentionYearExpiry:{budgetAcademicYears:{2569:{seconds:1}}}});
assert.equal(counts.get('budget-approval-staff'),0,'Expired annual grants do not badge');
grant(profile);
assert.equal(counts.get('budget-approval-staff'),1);
profileSub.failure({code:'permission-denied'});
assert.equal(counts.get('budget-approval-staff'),0,'Unreadable permissions clear badges');
assert.equal(counts.get('borrow-assets-staff'),0);
grant({...profile,disabled:true});
assert.equal(counts.get('budget-approval-staff'),0,'Disabled profiles cannot act');
events.get('sgcu:auth-state')({detail:{isAuthenticated:false}});assert.equal(displayed.length,0);assert.equal(hasStaff,false);assert.ok(subscriptions.every(s=>s.stopped));
assert.equal(window.sgcuWorkAction(savedActionRow),null);
console.log('Work queue: all requested status/role messages and exclusions, per-year council routing, notes, room names, expiry, owner/head access and logout isolation passed.');
