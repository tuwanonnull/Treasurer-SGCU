import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {derive} from '../../functions/staff-year-mutations.js';
import {processStaff,sweepRetention} from '../../functions/retention-service.js';
import {addMonths} from '../../functions/retention-policy.js';
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore'),{getAuth}=require('firebase-admin/auth');
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8320'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9120'||process.env.GCLOUD_PROJECT!=='demo-sgcu-full')throw Error('Dedicated full preview emulators required');
export const app=initializeApp({projectId:'demo-sgcu-full'}),db=getFirestore(app),auth=getAuth(app);
export const accounts=Object.fromEntries(['admin','head68','head69','member','expired','general'].map((uid,i)=>[uid,{uid,email:`683000${String(i+1).padStart(2,'0')}21@student.chula.ac.th`,password:'Full-site-demo-only-2026',label:({admin:'แอดมิน',head68:'เหรัญญิกปี 2568',head69:'เหรัญญิกปี 2569',member:'สตาฟใกล้หมดอายุ',expired:'สตาฟหมดอายุแล้ว',general:'บัญชีทั่วไป'})[uid]}]));
export async function seedHistory(now=Date.now()){
 const samples=[
  ['borrowAssetRequests','retention-15-months'],
  ['meetingRoomBookings','processing-failed','unavailable'],
  ['staffProfiles','staff-two-years'],
  ['budgetApprovalRequests','retention-24-months'],
  ['site_daily_unique_visitors','visitor-details-15-months']
 ];
 for(const [index,[collection,reason,errorCode]] of samples.entries()){
  const id='demo-history-'+index;
  await db.doc('retentionAudit/'+id).set({
   collection,reason,recordId:createHash('sha256').update(id).digest('hex'),
   at:new Date(now-(index+1)*86400000),policyVersion:1,
   ...(errorCode?{result:'failed',errorCode}:{result:'deleted'})
  });
 }
}
export async function seed(){
 const set=(p,d)=>db.doc(p).set(d),now=Date.now(),DAY=86400000;
 await db.recursiveDelete(db.collection('staffRetentionNotices'));
 for(const a of Object.values(accounts)){
  try{await auth.createUser({...a,emailVerified:true,displayName:a.label});}catch(e){if(e.code!=='auth/uid-already-exists'&&e.code!=='auth/email-already-exists')throw e;}
  await set('userProfiles/'+a.uid,{uid:a.uid,email:a.email,profileType:'student',firstName:a.label,lastName:'ทดสอบ',nickname:'จำลอง',studentId:a.email.split('@')[0],faculty:'วิศวกรรมศาสตร์',year:'2',phone:'0800000000',lineId:'demo-only'});
 }
 await set('systemAccess/status',{initialized:true});await set('systemAccess/administrators',{members:[{uid:'admin',email:accounts.admin.email}],actors:{}});await set('systemAdminGrants/admin',{uid:'admin',email:accounts.admin.email,active:true,positionId:'system-admin'});
 const pages=['budget-approval-staff','borrow-assets-staff','meeting-room-staff','staff-approval','project-live-staff','budget-meeting-staff','budget-meeting-settings-staff'];
 for(const [uid,year] of [['head68','2568'],['head69','2569'],['admin','2569']]){
 const position={name:'เหรัญญิก',code:`SGCU${year.slice(2)}.10.00.01-001`,yy:'00',zz:'01',academicYear:year,allowedPages:pages};
 await set('staffProfiles/'+accounts[uid].email,{email:accounts[uid].email,...derive([position])});
 }
 await set('retentionSettings/policy',{version:1,mode:'enabled',legacyStartedAt:new Date(now),mainCommit:'full-preview-only'});
 for(const [uid,days] of [['member',10],['expired',-24]]){
 const p={name:'ผู้ช่วยเหรัญญิก',code:`SGCU68.10.01.04-${uid==='member'?'001':'002'}`,yy:'01',zz:'04',academicYear:'2568',sourceApplicationId:uid,allowedPages:['borrow-assets-staff'],retentionStartedAt:new Date(now-730*DAY),retentionExpiresAt:new Date(now+days*DAY)};
 await set('staffProfiles/'+accounts[uid].email,{email:accounts[uid].email,...derive([p])});
 await set('staffApplications/'+uid,{status:'approved',applicantEmail:accounts[uid].email,applicantUid:uid,approvedPosition:p.name,approvedPositionCode:p.code,academicYear:'2568',createdAt:new Date(now-730*DAY)});
 await processStaff(db,db.doc('staffProfiles/'+accounts[uid].email),{now});
 }
 await db.doc('retentionSettings/policy').update({mode:'preview'});
 await set('borrowAssetRequests/demo-returned',{status:'returned',returnedAt:new Date(addMonths(now+8*DAY,-15))});
 await set('meetingRoomBookings/demo-held',{status:'completed',retentionHold:true,endAt:new Date(now-DAY)});
 await set('budgetApprovalRequests/demo-close',{status:'approved',createdAt:new Date(now-60*DAY)});
 await seedHistory(now);
 await sweepRetention({db,now});
 await set('organizationCatalog/demo-org',{name:'องค์กรกิจกรรมจำลอง',group:'ชมรม',code:'CLUB01',academicYear:'2569',status:'active'});
 await set('organizationRepresentativeApplications/demo-general',{status:'approved',applicantUid:'general',applicantEmail:accounts.general.email,academicYear:'2569',organizationId:'demo-org',organizationType:'ชมรม',organizationName:'องค์กรกิจกรรมจำลอง',requestType:'organization_representative',representativeRole:'president',createdAt:new Date(now),updatedAt:new Date(now)});
 await set('budgetApprovalSettings/global',{budgetActiveRounds:[{id:'demo-round',year:'2569',deadline:'2099-12-31',roundNo:'1'}]});
 await set('meetingRooms/demo-room',{name:'ห้องประชุมจำลอง',building:'อาคารกิจกรรม',floor:'2',capacity:20,active:true,status:'active',sortOrder:1});
 await set('borrowAssetCatalog/A001',{code:'A001',name:'ไมโครโฟนจำลอง',category:'อุปกรณ์',total:10,quantity:10,available:10,unit:'ชิ้น',active:true});
 await set('newsItems/demo-news',{title:'ยินดีต้อนรับสู่เว็บทดสอบ',body:'ข้อมูลในระบบนี้เป็นข้อมูลจำลองสำหรับทดลองใช้งาน',content:'ข้อมูลจำลองสำหรับทดลองใช้งาน',published:true,status:'published',date:'2026-01-01',publishAt:new Date(now-30*DAY),createdAt:new Date(now-30*DAY),updatedAt:new Date(now-30*DAY)});
}
