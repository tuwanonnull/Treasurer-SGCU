/* Route protected staff writes through server-side annual authorization. */
(function(){
 const stores=new WeakMap();
 window.sgcuStaffYearStore=base=>{
  if(stores.has(base))return stores.get(base);
  const snapshots=new Map(),timestamps=new WeakSet();
  const protectedRef=ref=>/^(staffProfiles|staffApplications|personnel\/main\/legacyProfiles|personnel\/main\/staffApplications)\/[^/]+$/.test(ref?.path||'');
  const serialize=value=>{
   if(value&&typeof value==='object'){
    if(timestamps.has(value))return {__staffServerTimestamp:true};
    if(typeof value.seconds==='number')return {seconds:value.seconds,nanoseconds:value.nanoseconds||0};
    if(Array.isArray(value))return value.map(serialize);
    return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).map(([k,v])=>[k,serialize(v)]));
   }return value;
  };
  const remember=snapshot=>{if(protectedRef(snapshot?.ref))snapshots.set(snapshot.ref.path,snapshot.exists()?serialize(snapshot.data()):null);return snapshot;};
  async function commit(operations){
   const current=window.sgcuAuth?.auth?.currentUser;
   if(!current)throw Error('กรุณาเข้าสู่ระบบ');
   // Keep preconditions from the reads used to build the proposed edits.
   const prepared=[];
   for(const op of operations){
    if(!snapshots.has(op.ref.path))remember(await (base.getDocFromServer||base.getDoc)(op.ref));
    prepared.push({path:op.ref.path,type:op.type,...(op.data?{data:serialize(op.data)}:{}),expected:snapshots.get(op.ref.path)});
   }
   for(let offset=0;offset<prepared.length;offset+=100){
    const token=await current.getIdToken();
    if(window.sgcuAuth?.auth?.currentUser?.uid!==current.uid)throw Error('บัญชีเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่');
    const projectId=window.sgcuAuth.auth.app.options.projectId;
    const endpoint=window.sgcuMeetingEmulator?'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/staffYears':`https://asia-southeast1-${projectId}.cloudfunctions.net/staffYears`;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    try{
     const chunk=prepared.slice(offset,offset+100);
     const response=await (globalThis.sgcuMigrationFetch || fetch)(endpoint,{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({operations:chunk})});
     const data=await response.json();
     if(!response.ok)throw Object.assign(Error(data.error||'บันทึกไม่สำเร็จ'),{staffYearError:true,code:response.status===403?'permission-denied':response.status===409?'aborted':'unknown'});
     chunk.forEach(op=>snapshots.delete(op.path));
    }catch(error){if(error.name==='AbortError')throw Error('ยังยืนยันผลไม่ได้ กรุณาโหลดข้อมูลใหม่ก่อนทำรายการซ้ำ');throw error;}
    finally{clearTimeout(timer)}
   }
  }
  const store={...base,
   serverTimestamp:()=>{const value=base.serverTimestamp();timestamps.add(value);return value;},
   getDoc:async ref=>remember(await base.getDoc(ref)),
   getDocFromServer:async ref=>remember(await (base.getDocFromServer||base.getDoc)(ref)),
   getDocs:async query=>{const result=await base.getDocs(query);result.docs.forEach(remember);return result;},
   setDoc:(ref,data,options)=>protectedRef(ref)?commit([{ref,type:'set',data}]):base.setDoc(ref,data,options),
   updateDoc:(ref,data)=>protectedRef(ref)?commit([{ref,type:'update',data}]):base.updateDoc(ref,data),
   deleteDoc:ref=>protectedRef(ref)?commit([{ref,type:'delete'}]):base.deleteDoc(ref),
   writeBatch:db=>{
    const operations=[];const batch={set:(ref,data,options)=>{operations.push({ref,data,options,type:'set'});return batch},update:(ref,data)=>{operations.push({ref,data,type:'update'});return batch},delete:ref=>{operations.push({ref,type:'delete'});return batch},commit:async()=>{
     if(operations.some(op=>protectedRef(op.ref))){if(operations.some(op=>!protectedRef(op.ref)))throw Error('ต้องแยกรายการตำแหน่งจากข้อมูลประเภทอื่น');return commit(operations)}
     const native=base.writeBatch(db);for(const op of operations){if(op.type==='delete')native.delete(op.ref);else if(op.type==='set')native.set(op.ref,op.data,op.options);else native.update(op.ref,op.data)}return native.commit();
    }};return batch;
   }
  };
  stores.set(base,store);return store;
 };
})();
