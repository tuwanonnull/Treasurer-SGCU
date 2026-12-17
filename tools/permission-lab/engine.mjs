import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {MIGRATION_COHORTS} from '../../functions/migration-runtime.js';
import {PEOPLE_PATHS} from '../../functions/people-layout.js';
import {SERVICE_PATHS} from '../../functions/service-layout.js';
import {SYSTEM_PATHS} from '../../functions/system-layout.js';
import {operations,actors,scenarios,supports,expectation} from './catalog.mjs';
export const PROJECT='demo-permission-lab',HOST='127.0.0.1:8193';
const mappings={...PEOPLE_PATHS,...SERVICE_PATHS,...SYSTEM_PATHS,newsItems:'content/main/news',downloadDocuments:'content/main/documents',organizationCatalog:'organizations/main/catalog',organizationRepresentativeApplications:'organizations/main/representativeApplications'};
const cohorts={userProfiles:'identity',authEmailAccess:'identity',staffApplications:'personnel',staffPositionCatalog:'personnel',publicCache:'cache',appSettings:'configuration',organizationCatalog:'organizations',organizationRepresentativeApplications:'organizations',newsItems:'content',downloadDocuments:'content'};
export function assertEnvironment(env=process.env){if(env.FIRESTORE_EMULATOR_HOST!==HOST||env.GCLOUD_PROJECT!==PROJECT)throw Error(`ต้องใช้ Emulator ${PROJECT} ที่ ${HOST} เท่านั้น`);}
const encode=v=>v instanceof Date?{timestampValue:v.toISOString()}:v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:{mapValue:{fields:fields(v)}};
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,encode(v)]));
const decode=v=>'timestampValue'in v?v.timestampValue:'stringValue'in v?v.stringValue:'booleanValue'in v?v.booleanValue:'integerValue'in v?Number(v.integerValue):'nullValue'in v?null:'arrayValue'in v?(v.arrayValue.values||[]).map(decode):Object.fromEntries(Object.entries(v.mapValue?.fields||{}).map(([k,x])=>[k,decode(x)]));
export class PermissionEngine {
 constructor(){assertEnvironment();this.root=`projects/${PROJECT}/databases/(default)/documents`;this.base=`http://${HOST}/v1/${this.root}`;}
 async request(suffix,body,authorization='owner'){
  const headers={'Content-Type':'application/json'};if(authorization)headers.Authorization='Bearer '+authorization;
  const r=await fetch(this.base+suffix,{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
  const data=await r.json();return {status:r.status,data};
 }
 async health(){const r=await this.request('/system/migrations/control/runtime');if(![200,404].includes(r.status))throw Error('Emulator ตอบกลับผิดปกติ');return true;}
 write(p,data,transforms=[]){return {update:{name:this.root+'/'+p,fields:fields(data)},updateTransforms:transforms.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))};}
 async seed(writes){const r=await this.request(':commit',{writes});if(r.status!==200)throw Error('เตรียมข้อมูลจำลองไม่สำเร็จ: '+(r.data.error?.message||r.status));}
 async document(p){const r=await this.request('/'+p);if(r.status===404)return null;if(r.status!==200)throw Error('อ่านผลทดสอบไม่สำเร็จ');return Object.fromEntries(Object.entries(r.data.fields||{}).map(([k,v])=>[k,decode(v)]));}
 token(actor,uid,email){if(actor.role==='guest')return null;const now=Math.floor(Date.now()/1000);return [{alg:'none',typ:'JWT'},{sub:uid,user_id:uid,email,email_verified:true,aud:PROJECT,iss:`https://securetoken.google.com/${PROJECT}`,iat:now,exp:now+3600}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.';}
 async run({operationId,actorId,scenarioId='normal',layout='grouped-v1'}){
  const op=operations.find(o=>o.id===operationId),actor=actors.find(a=>a.id===actorId),scenario=scenarios.find(s=>s.id===scenarioId);
  if(!op||!actor||!scenario||!['grouped-v1','legacy'].includes(layout)||!supports(op,scenarioId))throw Error('ชุดทดสอบไม่ถูกต้องหรือไม่รองรับสถานการณ์นี้');
  const start=Date.now(),expected=expectation(op,actor,scenarioId),id='lab-'+randomUUID(),uid=id+'-actor';
  const email=uid+(actor.emailType==='university'?'@chula.ac.th':'@example.test'),owner=scenarioId==='other-owner'?'another-owner@example.test':email;
  const map=k=>layout==='legacy'?k:mappings[k];
  const cohort=cohorts[op.resource]||(op.group==='budget'?'budget':op.group==='rooms'?'rooms':'borrowing');
  const runtime={epoch:2,writesPaused:scenarioId==='runtime-paused',layouts:Object.fromEntries(MIGRATION_COHORTS.map(c=>[c,layout]))};
  const seeds=[this.write('system/migrations/control/runtime',runtime),...MIGRATION_COHORTS.map(c=>this.write('system/migrations/layout/'+c,{activeLayout:layout,writesPaused:scenarioId==='cohort-paused'&&c===cohort}))];
  if(['staff','head'].includes(actor.role))seeds.push(this.write(map('staffProfiles')+'/'+email,{role:actor.role==='head'?'0':'1',allowedPages:['borrow-assets-staff'],borrowAcademicYears:[actor.state==='wrongYear'?'2568':'2569'],budgetAcademicYears:[actor.state==='wrongYear'?'2568':'2569'],headAcademicYears:actor.role==='head'?['2569']:[],...(actor.state==='inactive'?{retentionNoActivePositions:true}:{}),...(actor.state==='profileExpired'?{retentionAccessExpiresAt:new Date(Date.now()-60000)}:{})}));
  if(actor.emailType==='external')seeds.push(this.write(map('authEmailAccess')+'/'+email,{email,status:'approved',active:actor.state!=='revoked',startsAt:new Date(Date.now()-3600000),endsAt:new Date(Date.now()+(actor.state==='expired'?-60000:3600000))}));
  if(actor.role==='admin')seeds.push(this.write(map('systemAdminGrants')+'/'+uid,{uid,email,active:true}));
  let recordId=op.resource==='authEmailAccess'?id+'@example.test':op.resource==='userProfiles'?(scenarioId==='other-owner'?id+'-other':uid):id;
  const recordPath=map(op.resource)+'/'+recordId,eventId=op.id==='booking-delete'?'delete-meetingRoomBooking-'+recordId:id+'-event',eventPath=map('auditLogs')+'/'+eventId;
  const fixture=buildFixture(op,{id:recordId,uid,email,owner});
  if(fixture.before)seeds.push(this.write(recordPath,fixture.before));
  await this.seed(seeds);
  const before=await this.document(recordPath),token=this.token(actor,uid,email);
  const data=fixture.after;
  let event=null;
  if(op.action){
   const member=['booking-create','booking-cancel','borrow-create','staff-application'].includes(op.id);
   event={action:op.action,entityType:op.entityType,entityId:recordId,before:fixture.before,after:data,actorUid:scenarioId==='forged-audit'?'another-actor':uid,actorEmail:email,actorRole:member?'member':'staff',source:member?'web_app':'web_app_staff',metadata:{schemaVersion:2}};
  }
  if(op.resource==='meetingRoomBookings'&&data){data.lastAuditEventId=eventId;data.updatedByUid=uid;data.statusChangedBy=uid;fixture.transforms.push('statusChangedAt');}
  let writes=op.method==='delete'?[{delete:this.root+'/'+recordPath}]:[this.write(recordPath,data,fixture.transforms)];
  if(event&&scenarioId!=='missing-audit')writes.push(this.write(eventPath,event,['timestamp']));
  const response=op.method==='read'?await this.request('/'+recordPath,null,token):await this.request(':commit',{writes},token);
  const after=await this.document(recordPath),audit=event?await this.document(eventPath):null;
  const allowed=response.status===200,denied=response.status===403;
  const atomic=op.method==='read'?isDeepStrictEqual(before,after):allowed?(op.method==='delete'?after===null:after!==null)&&(!event||audit!==null):isDeepStrictEqual(before,after)&&audit===null;
  const pass=response.status===expected.httpStatus&&atomic;
  return {id,operationId,operation:op.label,group:op.group,method:op.method,transition:op.transition,actorId,actor:actor.label,role:actor.roleLabel,actorState:actor.stateLabel,emailType:actor.emailLabel,scenarioId,scenario:scenario.label,layout,expected,actual:{httpStatus:response.status,allowed,denied,outcome:allowed?'อนุญาต':denied?'ปฏิเสธ':'ระบบทดสอบขัดข้อง'},status:pass?'pass':(allowed||denied?'fail':'error'),durationMs:Date.now()-start,verification:{atomic,business:op.method==='read'?'อ่านข้อมูล':allowed?(op.method==='delete'?'ลบแล้ว':op.method==='create'?'สร้างแล้ว':'อัปเดตแล้ว'):'ข้อมูลไม่เปลี่ยน',audit:event?(audit?'บันทึกแล้ว':'ไม่ถูกสร้าง'):'การดำเนินการนี้ไม่เขียน audit'},details:{project:PROJECT,recordPath,auditPath:event?eventPath:null,simulatedUid:uid,simulatedEmail:email,before,requested:data,after,audit,error:response.data.error||null}};
 }
}
function buildFixture(op,{id,uid,email,owner}){
 const transforms=op.method==='read'||op.method==='delete'?[]:['updatedAt'];
 let data={name:'ข้อมูลทดสอบ'},before=null;
 if(op.resource==='meetingRoomBookings'){
  const base={roomId:'lab-room',roomName:'ห้องจำลอง',date:'2027-01-15',startTime:'08:00',endTime:'16:00',requesterEmail:op.id==='booking-create'||op.id==='booking-cancel'?owner:'requester@example.test',status:'pending'};
  before=op.method==='create'?null:{...base};data={...base,status:({'booking-approve':'approved','booking-reject':'rejected','booking-cancel':'cancel_requested'})[op.id]||'pending'};
  if(op.id==='booking-approve'){data.approvedBy=uid;data.approvalMethod='staff';transforms.push('approvedAt');}
 }
 else if(op.resource==='borrowAssetRequests'){
  const base={requesterEmail:['borrow-create','borrow-read'].includes(op.id)?owner:'requester@example.test',pickupDate:'2026-12-17',returnDate:'2026-12-18',academicYear:'2569',status:'pending',borrowProjectId:'',borrowProjectName:'',projectName:'โครงการทดสอบ'};
  before=op.method==='create'?null:{...base,status:op.id==='borrow-return'?'received':'pending'};data={...base,status:op.id==='borrow-status'?'approved':op.id==='borrow-return'?'returned':'pending'};
 }
 else if(op.resource==='newsItems'||op.resource==='downloadDocuments'){data={status:op.id==='news-publish'?'published':'draft',title:'ตัวอย่างทดสอบ'};if(op.method==='update')before={...data,status:'draft'};}
 else if(op.resource==='organizationCatalog')data={status:'active',name:'องค์กรทดสอบ'};
 else if(op.resource==='publicCache')data={items:[]};
 else if(op.resource==='authEmailAccess')data={email:id,status:'approved',active:true,startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000)};
 else if(op.resource==='appSettings')data={config:{}};
 else if(op.resource==='borrowAssetCatalog')data={name:'พัสดุทดสอบ',approved:true};
 else if(op.resource==='borrowAssetStockReservations')data={reserved:1};
 else if(op.resource==='meetingRoomHolidays')data={date:'2027-01-01',name:'วันงดจองทดสอบ'};
 else if(op.resource==='budgetMeetings'){data={academicYear:'2569',ownerUid:uid,title:'ประชุมทดสอบ',status:'active',currentPollId:''};transforms.splice(0,transforms.length,'createdAt');}
 else if(op.resource==='budgetMeetingPolls'){data={academicYear:'2569',ownerUid:uid,title:'โพลทดสอบ',status:'draft',kind:'satisfaction',summary:'',options:['yes'],optionIds:['yes'],voterCount:1};transforms.splice(0,transforms.length,'createdAt');}
 else if(op.resource==='budgetApprovalSettings')data={academicYear:'2569'};
 else if(op.resource==='budgetApprovalRequests'){data={academicYear:'2569',budgetRoundYear:'2569',status:'approved'};before={...data,status:'pending'};}
 else if(['staffApplications','organizationRepresentativeApplications'].includes(op.resource)){
  data={academicYear:'2569',status:op.id==='representative-review'?'approved':'pending',applicantUid:owner===email?uid:'another-user',applicantEmail:owner};
  if(op.method==='update')before={...data,status:'pending'};
 }
 else if(op.resource==='userProfiles')data={uid,email};
 if(op.method==='update'&&!before)before={...data};
 if(op.method==='delete')data=null;
 return {before,after:data,transforms};
}
