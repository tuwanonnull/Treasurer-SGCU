import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync('web/js/core/app.init.js','utf8');
const html=readFileSync('web/index.html','utf8');
function setup({accepted=false,guest=false,failWrite=false,failLogout=false,profile={},email='example@example.test',lateStore=false}={}) {
 const elements=new Map(),writes=[],routes=[];let logout=0;
 const element=id=>{if(!elements.has(id)){const classes=new Set();elements.set(id,{checked:false,disabled:false,hidden:false,textContent:'',listeners:{},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)},setAttribute(){},querySelectorAll:()=>[],addEventListener(type,handler){this.listeners[type]=handler;}});}return elements.get(id);};
 const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};};
 const localStorage=storage(),sessionStorage=storage();
 const user=guest?null:{uid:'test-user',email};
 const api={auth:{currentUser:user},async signOut(){logout++;if(failLogout)throw Error('offline');api.auth.currentUser=null;}};
 const context=vm.createContext({console,localStorage,sessionStorage,document:{getElementById:element,body:{classList:{add(){},remove(){}}}},pageViews:[{dataset:{page:'home'}},{dataset:{page:'budget-approval-request'}},{dataset:{page:'borrow-assets'}}],window:{sgcuAuth:api,localStorage,sessionStorage,sgcuFirestore:{db:{},doc:(_db,col,id)=>({col,id}),getDoc:async()=>({exists:()=>accepted,data:()=>({globalServiceConsentAccepted:true,globalServiceConsentVersion:'v4',privacyNoticeAcknowledged:true,privacyNoticeVersion:'v4'})}),serverTimestamp:()=>123,setDoc:async(ref,data,options)=>{if(failWrite)throw Error('offline');const saved=options?.merge?{...profile,...data}:data;assert.equal(ref.id,api.auth.currentUser.uid);assert.equal(saved.uid,api.auth.currentUser.uid,'profile owner UID required by rules');assert.equal(saved.email,api.auth.currentUser.email,'profile email must match auth token');Object.assign(profile,saved);writes.push({ref,data});}}},pendingConsentPage:'budget-approval-request',currentPage:'home',switchPage:async page=>routes.push(page),setStaffViewMode(){}});
 const readyStore=context.window.sgcuFirestore;
 if(lateStore)delete context.window.sgcuFirestore;
 const constants=source.slice(source.indexOf('  let consentAuthIdentity ='),source.indexOf('  const featureLoader ='));
 const logic=source.slice(source.indexOf('  const getConsentSubjects ='),source.indexOf('  window.addEventListener("sgcu:auth-state", async'));
 vm.runInContext(constants+logic+'\nglobalThis.test={showGlobalConsentModal,ensureGlobalConsentAccepted,consentRequiredPages};',context);
 if(lateStore)context.window.sgcuFirestore=readyStore;
 return {context,e:element,localStorage,sessionStorage,writes,routes,logout:()=>logout,api,test:context.test};
}
{
 const s=setup();s.localStorage.setItem('globalServiceConsent-persistent-v3:uid:test-user','accepted');
 assert.equal(await s.test.ensureGlobalConsentAccepted(),false,'v3 requires new acceptance');
 assert(s.test.consentRequiredPages.has('budget-approval-request'));assert(!s.test.consentRequiredPages.has('home'));
 s.test.showGlobalConsentModal();assert(s.e('globalConsentConfirm').disabled);
 await s.e('globalConsentConfirm').listeners.click();assert.equal(s.writes.length,0);
 s.e('globalConsentRules').checked=true;s.e('globalPrivacyAcknowledged').checked=true;s.e('globalConsentRules').listeners.change();
 await s.e('globalConsentConfirm').listeners.click();assert.equal(s.writes[0].data.globalServiceConsentVersion,'v4');assert.equal(await s.test.ensureGlobalConsentAccepted(),true);assert.deepEqual(s.routes,['budget-approval-request']);
}
{
 const s=setup({failWrite:true});s.test.showGlobalConsentModal();s.e('globalConsentRules').checked=true;s.e('globalPrivacyAcknowledged').checked=true;
 await s.e('globalConsentConfirm').listeners.click();assert.equal(await s.test.ensureGlobalConsentAccepted(),false);assert.equal(s.routes.length,0);assert(s.e('globalConsentModal').classList.contains('show'));assert.match(s.e('globalConsentMessage').textContent,/ไม่สำเร็จ/);
}
// Firebase's async bootstrap can finish after the page's DOMContentLoaded handler.
{
 const s=setup({lateStore:true});s.test.showGlobalConsentModal();
 s.e('globalConsentRules').checked=true;s.e('globalPrivacyAcknowledged').checked=true;
 await s.e('globalConsentConfirm').listeners.click();
 assert.equal(s.writes.length,1,'use Firebase when it becomes ready after page initialization');
 assert.deepEqual(s.routes,['budget-approval-request']);
 const accepted=setup({lateStore:true,accepted:true});
 assert.equal(await accepted.test.ensureGlobalConsentAccepted(),true,'read existing consent after delayed initialization');
}
// Consent must also work before profile creation and with incomplete/stale profiles.
for(const profile of [{},{uid:'test-user'},{uid:'test-user',email:'old@example.test',firstName:'Existing'}]){
 const s=setup({profile,email:'Member@chula.ac.th'});
 s.test.showGlobalConsentModal();s.e('globalConsentRules').checked=true;s.e('globalPrivacyAcknowledged').checked=true;
 await s.e('globalConsentConfirm').listeners.click();
 assert.equal(s.writes.length,1);assert.equal(profile.uid,'test-user');assert.equal(profile.email,'Member@chula.ac.th');
 assert.equal(profile.privacyNoticeAcknowledged,true);assert.equal(profile.privacyNoticeVersion,'v4');
 assert.equal(profile.globalServiceConsentVersion,'v4');assert.equal(profile.globalServiceConsentAcceptedAt,123);
 if('firstName' in profile)assert.equal(profile.firstName,'Existing');
 assert.deepEqual(s.routes,['budget-approval-request']);
}
for(const button of ['globalConsentCancel','globalConsentClose']){
 const s=setup();s.test.showGlobalConsentModal();await s.e(button).listeners.click();assert.equal(s.logout(),1);assert.deepEqual(s.routes,['home']);assert.equal(s.writes.length,0);
}
{
 const s=setup({failLogout:true});s.test.showGlobalConsentModal();await s.e('globalConsentCancel').listeners.click();assert(s.e('globalConsentModal').classList.contains('show'));assert.equal(s.routes.length,0);assert.match(s.e('globalConsentMessage').textContent,/ออกจากระบบไม่สำเร็จ/);
}
for(const options of [{accepted:true},{guest:true}]){
 const s=setup(options);s.test.showGlobalConsentModal({prefillAccepted:options.accepted});assert(s.e('globalConsentConfirm').hidden);await s.e('globalConsentClose').listeners.click();assert.equal(s.logout(),0);assert.equal(s.writes.length,0);
}
const modal=html.slice(html.indexOf('<!-- Terms of Service v4 -->'),html.indexOf('<!-- @include partials/pdf/advance-loan-document.html -->'));
assert.equal((modal.match(/<article /g)||[]).length,2);
assert.equal((modal.match(/<h3 class="modal-section-title">/g)||[]).length,29);
assert(!source.includes('initializeConsentAccordion'));
assert(modal.includes('privacyDocumentTitle'));
assert(modal.includes('<table>'));
assert.equal((modal.match(/type="checkbox"/g)||[]).length,2);
assert(modal.includes('บัญชีอื่นที่ได้รับอนุญาตตามเงื่อนไขของระบบ'));
assert(!modal.includes('บุคคลที่มีบัญชี Google สามารถสมัครบัญชี'));
// Execute the actual booking time guards for new and rescheduled bookings.
const booking=readFileSync('web/js/features/booking/app.meeting-room-booking.js','utf8');
for(const [start,end,input] of [['    const startAt = toDateTime(date, startTime);','    const restriction = getNoShowRestriction','new'],['    const nextStartAt = toDateTime(nextDate, nextStartTime);','    if (!isStaffUser() && nextStartAt > latestAllowed)','reschedule']]){
 const a=booking.indexOf(start,booking.indexOf('  const submitBooking ='));
 const b=booking.indexOf(end,a);assert(a>=0&&b>a);
 const code=booking.slice(a,b);
 for(const offset of [-1,60000]){
  const now=Date.now(),messages=[];
  const FixedDate=class extends Date {constructor(...args){super(...(args.length?args:[now]));}};
  const ctx={Date:FixedDate,date:'',startTime:'start',endTime:'end',nextDate:'',nextStartTime:'start',nextEndTime:'end',toDateTime:(_d,t)=>new Date(now+(t==='start'?offset:3600000)),isStaffUser:()=>false,setMessage:m=>messages.push(m),setRescheduleMessage:m=>messages.push(m)};
  const result=vm.runInNewContext('(function(){'+code+'return true;})()',ctx);
  assert.equal(result,offset<0?undefined:true,input);assert.equal(messages.length,offset<0?1:0,input);
 }
}
console.log('Terms v4: version gating, all private routes, durable acceptance, failure handling, decline/close logout, read-only review, full text and booking/reschedule time guards passed.');
