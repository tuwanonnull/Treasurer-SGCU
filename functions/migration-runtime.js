import {randomUUID} from 'node:crypto';
export const MIGRATION_COHORTS=['identity','personnel','organizations','projects','borrowing','rooms','budget','content','configuration','cache','audit','retention','notifications','analytics','migration-state'];
export const MIGRATION_CONTROL='system/migrations/control/runtime';
export const MIGRATION_LEASES='system/migrations/leases';
const unavailable=()=>Object.assign(Error('กำลังสลับระบบ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง'),{status:503});
export function migrationState(snapshot){
 if(!snapshot.exists)return {epoch:0,writesPaused:false,managed:false};
 const value=snapshot.data();
 if(!Number.isSafeInteger(value.epoch)||value.epoch<1||typeof value.writesPaused!=='boolean')throw unavailable();
 if(value.layouts!==undefined&&(!value.layouts||Array.isArray(value.layouts)||typeof value.layouts!=='object'||Object.keys(value.layouts).length!==MIGRATION_COHORTS.length||MIGRATION_COHORTS.some(c=>!['legacy','grouped-v1'].includes(value.layouts[c]))))throw unavailable();
 return {...value,managed:true};
}
export async function migrationEpoch(db){const s=migrationState(await db.doc(MIGRATION_CONTROL).get());if(s.writesPaused)throw unavailable();return s.epoch;}
export async function guardMigration(tx,db,epoch){const s=migrationState(await tx.get(db.doc(MIGRATION_CONTROL)));if(s.writesPaused||s.epoch!==epoch)throw unavailable();}
// A lease is deliberately not expired by a clock: a killed worker needs operator review.
// Pausing admission and waiting for zero leases prevents external effects crossing cutover.
export async function withMigrationLease(db,kind,callback,{expectedEpoch}={}){
 const control=db.doc(MIGRATION_CONTROL),ref=db.collection(MIGRATION_LEASES).doc(randomUUID());
 const managed=await db.runTransaction(async tx=>{
  const s=migrationState(await tx.get(control));if(s.writesPaused)throw unavailable();
  if(s.managed&&expectedEpoch!==undefined&&String(s.epoch)!==expectedEpoch)throw Object.assign(Error('เวอร์ชันหน้าเว็บเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่'),{status:409});
  if(s.managed)tx.create(ref,{kind,epoch:s.epoch,startedAt:new Date()});return s.managed;
 });
 try{return await callback();}finally{if(managed)await ref.delete();}
}
export function migrationHttp(dbProvider,handler){return async(req,res)=>{
 if(req.method==='OPTIONS')return handler(req,res);
 try{return await withMigrationLease(dbProvider(),'http',()=>handler(req,res),{expectedEpoch:req.get('X-SGCU-Layout-Epoch')||''});}
 catch(error){res.set('Access-Control-Allow-Origin',req.get('origin')||'*');res.set('Cache-Control','no-store');return res.status(error.status||503).json({error:error.status?error.message:'ระบบยังไม่พร้อม กรุณาลองใหม่'});}
};}
