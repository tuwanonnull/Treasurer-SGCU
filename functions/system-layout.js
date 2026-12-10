import {peopleLogicalPath} from './people-layout.js';
export const SYSTEM_PATHS={
  "appSettings": "system/configuration/settings",
  "academicYears": "system/configuration/academicYears",
  "publicCache": "system/cache/entries",
  "auditLogs": "system/audit/generalEvents",
  "systemAdminAudit": "system/audit/adminEvents",
  "staffYearAudit": "system/audit/staffEvents",
  "academicYearAudit": "system/audit/academicYearEvents",
  "projectAdminAudit": "system/audit/projectEvents",
  "budgetRequestAudit": "system/audit/budgetRequestEvents",
  "budgetRoundAudit": "system/audit/budgetRoundEvents",
  "retentionSettings": "system/retention/settings",
  "retentionRuns": "system/retention/runs",
  "retentionCursors": "system/retention/cursors",
  "retentionAudit": "system/retention/audit",
  "pushSubscriptions": "system/notifications/subscriptions",
  "pushNotificationEvents": "system/notifications/events",
  "pushRateLimits": "system/notifications/rateLimits",
  "pushDeviceLocks": "system/notifications/deviceLocks",
  "site_daily_visitors": "system/analytics/dailyVisits",
  "site_daily_unique_visitors": "system/analytics/dailyUniqueVisits",
  "site_page_visitors": "system/analytics/pageVisits",
  "site_stats": "system/analytics/totals",
  "staffAccountSyncState": "system/migrations/staffAccountSyncState",
  "staffAccountMigrationIssues": "system/migrations/issues"
};
const cohorts={"appSettings": "configuration", "academicYears": "configuration", "publicCache": "cache", "auditLogs": "audit", "systemAdminAudit": "audit", "staffYearAudit": "audit", "academicYearAudit": "audit", "projectAdminAudit": "audit", "budgetRequestAudit": "audit", "budgetRoundAudit": "audit", "retentionSettings": "retention", "retentionRuns": "retention", "retentionCursors": "retention", "retentionAudit": "retention", "pushSubscriptions": "notifications", "pushNotificationEvents": "notifications", "pushRateLimits": "notifications", "pushDeviceLocks": "notifications", "site_daily_visitors": "analytics", "site_daily_unique_visitors": "analytics", "site_page_visitors": "analytics", "site_stats": "analytics", "staffAccountSyncState": "migration-state", "staffAccountMigrationIssues": "migration-state"};
export const SYSTEM_COHORTS=[...new Set(Object.values(cohorts))];
export const systemCohort=key=>cohorts[key];
export function systemLogicalPath(path){
 if(typeof path!=="string")return path;
 for(const [key,value]of Object.entries(SYSTEM_PATHS))if(path===value||path.startsWith(value+"/"))return key+path.slice(value.length);
 return path;
}
const logicalPath=path=>systemLogicalPath(peopleLogicalPath(path));
const scoped=Symbol('system-layout');
export const systemSelection=db=>db[scoped]||null;
export async function systemDatabase(db){
 if(db[scoped])return db;
 const markers=SYSTEM_COHORTS.map(c=>db.doc('system/migrations/layout/'+c));
 const parse=s=>{const d=s.exists?s.data():{activeLayout:'legacy',writesPaused:false};if(!['legacy','grouped-v1'].includes(d.activeLayout)||d.writesPaused!==false)throw Object.assign(Error('กำลังย้ายข้อมูลระบบ กรุณาลองใหม่'),{status:503});return d.activeLayout;};
 const selected=(await Promise.all(markers.map(r=>r.get()))).map(parse),selection=Object.fromEntries(SYSTEM_COHORTS.map((c,i)=>[c,selected[i]]));
 const map=path=>{
  const logical=logicalPath(path),key=logical.split('/')[0],cohort=systemCohort(key);
  if(!cohort)return path;
  // Explicit physical paths are never silently redirected to another layout.
  if(logical!==path){if(selection[cohort]!=='grouped-v1')throw Object.assign(Error('Inactive system layout'),{status:503});return path;}
  if(selection[cohort]!=='grouped-v1')return path;
  return SYSTEM_PATHS[key]+path.slice(key.length);
 };
 const unwrapped=new WeakMap(),raw=value=>{const ref=unwrapped.get(value)||value;if(typeof ref?.get==='function'&&ref?.firestore&&ref?.path&&systemCohort(logicalPath(ref.path).split('/')[0])&&map(logicalPath(ref.path))!==ref.path)throw Object.assign(Error('Inactive system path'),{status:503});return ref;};
 const guard=async tx=>{const current=await Promise.all(markers.map(r=>tx.get(r)));if(current.some((s,i)=>parse(s)!==selected[i]))throw Object.assign(Error('System layout changed'),{status:503});};
 const snapshot=s=>{
  if(!s)return s;
  return new Proxy(s,{get(target,key){
   if(key==='ref'&&target.ref)return doc(logicalPath(target.ref.path));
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
 const collection=logical=>wrapQuery(db.collection(map(logical)),logicalPath(logical));
 const doc=logical=>{
  const ref=db.doc(map(logical)),wrapped=new Proxy(ref,{get(target,key){
   if(key==='collection')return name=>collection(logicalPath(logical)+'/'+name);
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
