// In-memory test/preview backend. Never imported by production Functions.
import {manageAcademicYears} from '../../functions/academic-years.js';
export function createAcademicYearTestRuntime(){
 const users=Object.fromEntries(['admin','head68','head69','staff','outsider'].map(id=>[id,{uid:id,email:id+'@example.com',emailVerified:true}]));
 const records=new Map([
  ['systemAccess/administrators',{members:[{uid:'admin',email:users.admin.email}]}],
  ['staffProfiles/'+users.head68.email,{positions:[{name:'เหรัญญิก',code:'SGCU68.10.00.01-001'}]}],
  ['staffProfiles/'+users.head69.email,{positions:[{name:'เหรัญญิก',code:'SGCU69.10.00.01-001'}]}],
  ['staffProfiles/'+users.staff.email,{positions:[{name:'ผู้ช่วยเหรัญญิก',code:'SGCU69.10.01.04-001'}]}]
 ]);
 let sequence=0,queue=Promise.resolve();
 const snapshot=key=>({exists:records.has(key),data:()=>structuredClone(records.get(key))});
 const merge=(a,b)=>{const out={...a};for(const [k,v] of Object.entries(b))out[k]=v&&typeof v==='object'&&!Array.isArray(v)?merge(a?.[k]||{},v):v;return out};
 const db={collection:name=>({doc:(id=String(++sequence))=>({key:name+'/'+id})}),runTransaction:fn=>{
  const task=queue.then(async()=>{const writes=[];let writing=false;
   const result=await fn({get:async ref=>{if(writing)throw Error('read after write');return snapshot(ref.key)},set:(ref,value,options)=>{writing=true;writes.push(()=>records.set(ref.key,options?.merge?merge(records.get(ref.key),value):value))},delete:ref=>{writing=true;writes.push(()=>records.delete(ref.key))},create:(ref,value)=>{writing=true;writes.push(()=>{if(records.has(ref.key))throw Error('already exists');records.set(ref.key,value)})}});
   writes.forEach(write=>write());return result;
  });queue=task.catch(()=>{});return task;
 }};
 const auth={verifyIdToken:async id=>{if(!users[id])throw Error('unknown');return {...users[id],email_verified:users[id].emailVerified}},getUser:async id=>users[id]};
 return {users,records,auth,db,call:(id,input)=>manageAcademicYears('Bearer '+id,input,{auth,db,timestamp:()=>new Date().toISOString()})};
}
