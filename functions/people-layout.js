import {migrationEpoch,guardMigration} from './migration-runtime.js';
export const PEOPLE_PATHS={userProfiles:'identity/main/users',authEmailAccess:'identity/main/emailAccess',authAccessRequests:'identity/main/accessRequests',systemAccess:'identity/main/accessConfiguration',systemAdminGrants:'identity/main/administrators',systemAdminInvitations:'identity/main/adminInvitations',projectSystemAdmins:'identity/main/legacyProjectAdministrators',staffProfiles:'personnel/main/legacyProfiles',staffAccounts:'personnel/main/staffAccounts',staffApplications:'personnel/main/staffApplications',staffPositionCatalog:'personnel/main/positionCatalog',staffPositionCodeCounters:'personnel/main/counters',staffRetentionNotices:'personnel/main/renewalNotices'};
export const peopleCohort=key=>PEOPLE_PATHS[key]?.split('/')[0];
export function peopleLogicalPath(path){
 if(typeof path!=='string')return path;
 for(const [key,value]of Object.entries(PEOPLE_PATHS))if(path===value||path.startsWith(value+'/'))return (key+path.slice(value.length)).replace(/^(staffAccounts\/[^/]+)\/assignments(?=\/|$)/,'$1/positions').replace(/^(staffAccounts\/[^/]+)\/legacyApplications(?=\/|$)/,'$1/applications');
 return path;
}
const scoped=Symbol('people-layout');
export const peopleSelection=db=>db[scoped]||null;
export async function peopleDatabase(db){
 if(db[scoped])return db;
 const markers=['identity','personnel'].map(c=>db.doc('system/migrations/layout/'+c));
 const parse=s=>{const d=s.exists?s.data():{activeLayout:'legacy',writesPaused:false};if(!['legacy','grouped-v1'].includes(d.activeLayout)||d.writesPaused!==false)throw Object.assign(Error('กำลังย้ายข้อมูลบัญชีหรือสิทธิ์ กรุณาลองใหม่'),{status:503});return d.activeLayout;};
 const selected=(await Promise.all(markers.map(r=>r.get()))).map(parse),selection=Object.fromEntries(['identity','personnel'].map((c,i)=>[c,selected[i]]));
 const epoch=await migrationEpoch(db);
 const map=path=>{
  const logical=peopleLogicalPath(path),key=logical.split('/')[0],cohort=peopleCohort(key);
  // Explicit physical paths are never silently redirected to another layout.
  if(logical!==path){if(selection[cohort]!=='grouped-v1')throw Object.assign(Error('Inactive people layout'),{status:503});return path;}
  if(selection[cohort]!=='grouped-v1')return path;
  return (PEOPLE_PATHS[key]+path.slice(key.length)).replace(/^(personnel\/main\/staffAccounts\/[^/]+)\/positions(?=\/|$)/,'$1/assignments').replace(/^(personnel\/main\/staffAccounts\/[^/]+)\/applications(?=\/|$)/,'$1/legacyApplications');
 };
 const unwrapped=new WeakMap(),raw=value=>{const ref=unwrapped.get(value)||value;if(typeof ref?.get==='function'&&ref?.firestore&&ref?.path&&peopleCohort(peopleLogicalPath(ref.path).split('/')[0])&&map(peopleLogicalPath(ref.path))!==ref.path)throw Object.assign(Error('Inactive people path'),{status:503});return ref;};
 const guard=async tx=>{await guardMigration(tx,db,epoch);const current=await Promise.all(markers.map(r=>tx.get(r)));if(current.some((s,i)=>parse(s)!==selected[i]))throw Object.assign(Error('People layout changed'),{status:503});};
 const snapshot=s=>{
  if(!s)return s;
  return new Proxy(s,{get(target,key){
   if(key==='ref'&&target.ref)return doc(peopleLogicalPath(target.ref.path));
   if(key==='docs')return target.docs.map(snapshot);
   if(key==='forEach')return callback=>target.docs.forEach(d=>callback(snapshot(d)));
   const v=target[key];return typeof v==='function'?v.bind(target):v;
  }});
 };
 const transaction=(callback,options)=>db.runTransaction(async tx=>{
  await guard(tx);
  return callback(new Proxy(tx,{get(target,key){
   if(key==='get')return async ref=>snapshot(await target.get(raw(ref)));
   if(key==='getAll')return async(...refs)=>(await target.getAll(...refs.map(raw))).map(snapshot);
   if(['set','update','create','delete'].includes(key))return(...args)=>target[key](...args.map(raw));
   const v=target[key];return typeof v==='function'?v.bind(target):v;
  }}));
 },options);
 const wrapQuery=(ref,logical)=>{
  const wrapped=new Proxy(ref,{get(target,key){
   if(key==='doc')return id=>doc(logical+'/'+(id??target.doc().id));
   if(key==='get')return async()=>snapshot(await target.get());
   if(key==='add')return async data=>{const r=doc(logical+'/'+target.doc().id);await r.create(data);return r;};
   if(['where','orderBy','limit','limitToLast','offset','startAfter','startAt','endAt','endBefore','select'].includes(key))return(...args)=>wrapQuery(target[key](...args.map(raw)),logical);
   const v=target[key];return typeof v==='function'?v.bind(target):v;
  }});unwrapped.set(wrapped,ref);return wrapped;
 };
 const collection=logical=>wrapQuery(db.collection(map(logical)),peopleLogicalPath(logical));
 const doc=logical=>{
  const ref=db.doc(map(logical)),wrapped=new Proxy(ref,{get(target,key){
   if(key==='collection')return name=>collection(peopleLogicalPath(logical)+'/'+name);
   if(key==='get')return async()=>snapshot(await target.get());
   if(['create','set','update','delete'].includes(key))return(...args)=>transaction(tx=>{tx[key](ref,...args);});
   const v=target[key];return typeof v==='function'?v.bind(target):v;
  }});unwrapped.set(wrapped,ref);return wrapped;
 };
 return new Proxy(db,{get(target,key){
  if(key===scoped)return selection;
  if(key==='collection')return collection;
  if(key==='doc')return doc;
  if(key==='getAll')return async(...refs)=>(await target.getAll(...refs.map(raw))).map(snapshot);
  if(key==='runTransaction')return transaction;
  if(key==='batch')return()=>{const entries=[],batch={commit:()=>transaction(tx=>{for(const[k,args]of entries)tx[k](...args);})};for(const k of ['set','update','create','delete'])batch[k]=(...args)=>{entries.push([k,args]);return batch;};return batch;};
  const v=target[key];return typeof v==='function'?v.bind(target):v;
 }});
}
