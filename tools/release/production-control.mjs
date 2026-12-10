// Explicit, version-checked control transitions. Business documents are never
// updated or deleted here; grouped activation stays frozen until a separate open.
import {MIGRATION_COHORTS as cohorts} from '../../functions/migration-runtime.js';
import {digest,fieldDigest,validateBackup} from '../migrations/typed-backup.mjs';
import {assertSourceUnchanged} from '../migrations/firestore-transfer-rest.mjs';
import {domains} from '../migrations/database-layout.mjs';
import {applyExecutablePlan} from '../migrations/production-copy.mjs';
export const CONTROL='system/migrations/control/runtime';
const fail=(condition,message)=>{if(!condition)throw Error(message);};
const str=stringValue=>({stringValue}),integer=n=>({integerValue:String(n)});
const selected=layout=>({mapValue:{fields:Object.fromEntries(cohorts.map(c=>[c,str(layout)]))}});
const state=(doc,epoch,layout,paused)=>{
 const f=doc?.fields;
 fail(doc?.updateTime&&f.epoch?.integerValue===String(epoch)&&f.writesPaused?.booleanValue===paused,'Unexpected control state');
 fail(digest(f.layouts)===digest(selected(layout)),'Incomplete or unexpected layouts');return f;
};
export function categoryFields(years){
 fail(years.every(y=>/^25\d{2}$/.test(y)),'Invalid project years');
 const labels={'identity/main':'บัญชีและสิทธิ์','personnel/main':'บุคลากร','organizations/main':'องค์กร','content/main':'เนื้อหาเว็บไซต์','services/borrowing':'ยืม–คืนพัสดุ','services/rooms':'ห้องประชุม','services/budget':'งบประมาณ','system/configuration':'ค่าตั้งค่า','system/cache':'แคช','system/audit':'ประวัติการทำงาน','system/retention':'อายุข้อมูล','system/notifications':'การแจ้งเตือน','system/analytics':'สถิติ','system/migrations':'สถานะการย้ายข้อมูล',...Object.fromEntries(years.map(y=>['projects/'+y,'โครงการปี '+y]))};
 return Object.fromEntries(Object.entries(labels).map(([p,label])=>[p,{kind:str('category'),label:str(label),layoutVersion:integer(1)}]));
}
async function verifyCopied(client,copy,snapshot){
 fail(copy?.checksum===digest(copy.payload)&&snapshot?.checksum===digest(snapshot.payload)&&copy.payload.snapshotChecksum===snapshot.checksum,'Copy evidence mismatch');
 validateBackup(snapshot.payload.backup);
 await assertSourceUnchanged(client,snapshot.payload.backup);
 const expected=new Map(copy.payload.records.map(r=>[r.target,r.hash]));
 const categories=categoryFields([...new Set(copy.payload.records.filter(r=>r.target.startsWith('projects/')).map(r=>r.target.split('/')[1]))]);
 const found=new Map();
 for(const d of await client.verificationDocuments(domains)){
  if(/^system\/migrations\/(control|layout|leases|runs|cutovers)\//.test(d.path))continue;
  if(categories[d.path]){fail(fieldDigest(d.fields)===fieldDigest(categories[d.path]),'Category changed');continue;}
  fail(expected.get(d.path)===fieldDigest(d.fields),'Unexpected or changed grouped data');found.set(d.path,d);
 }
 fail(found.size===expected.size,'Incomplete grouped data');
 return {documents:found.size,categories};
}
export async function controlPlan(client,action,{releaseDigest,copy,snapshot,now=new Date().toISOString()}={}){
 fail(/^[a-f0-9]{64}$/.test(releaseDigest||''),'Release required');
 fail(['initialize','freeze','stage-grouped','open-grouped'].includes(action),'Unknown transition');
 const current=await client.get(CONTROL),writes=[];
 if(action!=='freeze')fail((await client.listDocuments('system/migrations/leases')).length===0,'Workers still active');
 let fields;
 if(action==='initialize'){
  fail(!current,'Control already exists');
  fail((await client.collections('system/migrations')).length===0,'Existing migration state requires review');
  fields={epoch:integer(1),writesPaused:{booleanValue:false},layouts:selected('legacy'),releaseDigest:str(releaseDigest),initializedAt:{timestampValue:now},legacyRetentionDays:integer(14)};
 }else{
  fields=structuredClone(state(current,action==='open-grouped'?2:1,action==='open-grouped'?'grouped-v1':'legacy',action!=='freeze'));
  fail(fields.releaseDigest?.stringValue===releaseDigest,'Wrong release');
  if(action==='freeze'){
   fail(Date.parse(now)-Math.max(Date.parse(fields.initializedAt?.timestampValue),Date.parse(current.createTime))>=310000,'Unmanaged request drain interval not elapsed');
   fields.writesPaused={booleanValue:true};fields.frozenAt={timestampValue:now};
  }else{
   fail(copy?.payload?.releaseDigest===releaseDigest,'Wrong copy release');
   if(action==='stage-grouped'){
    const result=await applyExecutablePlan(client,async()=>{throw Error('Copy incomplete; activation cannot create business data');},copy,snapshot,{expectedChecksum:copy.checksum});
    fail(result.complete&&result.copied===0,'Copy verification incomplete');
    // applyExecutablePlan above already checks every source/target and receipt.
    const categories=categoryFields([...new Set(copy.payload.records.filter(r=>r.target.startsWith('projects/')).map(r=>r.target.split('/')[1]))]);
    for(const [p,f]of Object.entries(categories)){const existing=await client.get(p);if(existing)fail(fieldDigest(existing.fields)===fieldDigest(f),'Foreign category');else writes.push({path:p,fields:f,precondition:{exists:false}});}
    fields.epoch=integer(2);fields.layouts=selected('grouped-v1');fields.copyPlanDigest=str(copy.checksum);fields.stagedAt={timestampValue:now};
   }else{
    fail(fields.copyPlanDigest?.stringValue===copy.checksum,'Wrong staged copy');
    await verifyCopied(client,copy,snapshot);
    fields.writesPaused={booleanValue:false};fields.activatedAt={timestampValue:now};
    // Apply refuses plans older than ten minutes; this margin guarantees at
    // least fourteen full days after the actual server commit.
    fields.legacyCleanupNotBefore={timestampValue:new Date(Date.parse(now)+14*86400000+600000).toISOString()};
   }
  }
 }
 if(['initialize','stage-grouped'].includes(action))for(const cohort of cohorts){
  const p='system/migrations/layout/'+cohort,existing=await client.get(p);
  const f={activeLayout:str(action==='initialize'?'legacy':'grouped-v1'),writesPaused:{booleanValue:false}};
  if(action==='initialize')fail(!existing,'Existing marker');
  else fail(existing?.fields.activeLayout?.stringValue==='legacy'&&existing.fields.writesPaused?.booleanValue===false,'Marker drift');
  writes.push({path:p,fields:f,precondition:existing?{updateTime:existing.updateTime}:{exists:false}});
 }
 writes.push({path:CONTROL,fields,precondition:current?{updateTime:current.updateTime}:{exists:false}});
 const fresh=await client.get(CONTROL);fail((fresh?.updateTime||null)===(current?.updateTime||null),'Control changed during review');
 const payload={format:'sgcu-control-transition-v1',action,releaseDigest,createdAt:now,copyPlanDigest:copy?.checksum||null,writes};
 return {payload,checksum:digest(payload)};
}
export async function applyControlPlan(client,commit,plan,options){
 fail(plan?.checksum===digest(plan.payload),'Control plan digest mismatch');
 const rebuilt=await controlPlan(client,plan.payload.action,{...options,releaseDigest:plan.payload.releaseDigest,now:plan.payload.createdAt});
 fail(rebuilt.checksum===plan.checksum,'Control plan changed');
 // Every write is constrained by the rebuilt transition and its server version.
 await commit(plan.payload.writes.map(w=>({update:{name:client.database+'/documents/'+w.path,fields:w.fields},currentDocument:w.precondition})));
 const after=await client.get(CONTROL);fail(fieldDigest(after.fields)===fieldDigest(plan.payload.writes.at(-1).fields),'Control readback mismatch');
 return {action:plan.payload.action,planDigest:plan.checksum,epoch:Number(after.fields.epoch.integerValue),writesPaused:after.fields.writesPaused.booleanValue,controlUpdateTime:after.updateTime};
}
