(function () {
 const $=id=>document.getElementById(id),panel=$('academicYearPanel');
 if(!panel||panel.dataset.mounted)return;panel.dataset.mounted='true';
 const year=$('academicYearValue'),load=$('academicYearLoad'),form=$('academicYearForm'),status=$('academicYearStatus'),save=$('academicYearSave'),openControls=$('academicYearOpenControls'),reviewed=$('academicYearReviewed'),open=$('academicYearOpen');
 let record=null,busy=false,generation=0;
 const signerList=$('academicYearSigners'),notice=$('academicYearSignerNotice'),edit=$('academicYearEditSigners');
 const labels={viceRectorName:'ชื่อรองอธิการบดี',treasurerName:'ชื่อเหรัญญิก',treasurerPhone:'เบอร์โทรเหรัญญิก',presidentName:'ชื่อนายกสโมสรนิสิต',approvalMeetingBody:'หน่วยงานอนุมัติ'};
 const complete=()=>Object.keys(labels).every(key=>record?.currentSigners?.[key]?.trim());
 const currentUser=()=>window.sgcuAuth?.auth?.currentUser;
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
 year.value=String(Number(parts.year)+543-(Number(parts.month)<6?1:0));
 function controls(){
  year.disabled=load.disabled=busy;
  panel.setAttribute('aria-busy',String(busy));
  form.hidden=!record;
  form.querySelectorAll('input,select,button').forEach(el=>el.disabled=busy||!record?.canManage||record.status==='open');
  save.disabled=busy||!record?.canManage||record.status==='open'||!complete();
  openControls.hidden=!record?.canManage||record.status!=='draft';
  reviewed.disabled=busy||!record?.reviewReady;open.disabled=busy||!record?.reviewReady||!reviewed.checked;
 }
 function clear(){delete panel.dataset.yearStatus;generation++;busy=false;record=null;reviewed.checked=false;form.reset();controls();}
 function render(data){
  record=data;reviewed.checked=false;
  signerList.replaceChildren();
  panel.dataset.yearStatus=data.status;
  const count=Object.keys(labels).filter(key=>data.currentSigners?.[key]?.trim()).length;
  $('academicYearSignerCount').textContent=`ครบ ${count}/${Object.keys(labels).length} รายการ`;
  $('academicYearSignerCount').dataset.complete=String(complete());
  save.hidden=data.status==='open'||data.reviewReady;
  $('academicYearPrepareHint').hidden=save.hidden;
  $('academicYearOpenHint').textContent=data.reviewReady?`กำลังจะเปิดปีการศึกษา ${data.year} กรุณาตรวจข้อมูลอีกครั้งก่อนยืนยัน`:'ข้อมูลผู้ลงนามมีการเปลี่ยนแปลง กรุณาเตรียมข้อมูลชุดปัจจุบันในขั้นตอนที่ 2 อีกครั้ง';
  open.textContent=`เปิดปีการศึกษา ${data.year}`;
  for(const [key,label] of Object.entries(labels)){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=data.currentSigners?.[key]||'ยังไม่ได้ตั้งค่า';dd.classList.toggle('is-missing',!data.currentSigners?.[key]?.trim());signerList.append(dt,dd);}
  notice.textContent=!data.canManage?'บัญชีนี้ดูข้อมูลได้ หากต้องการเตรียมหรือเปิดปี ให้ใช้บัญชีหัวหน้าสตาฟ เหรัญญิกของปีนี้ หรือแอดมินระบบ':!complete()?'ยังตั้งค่าผู้ลงนามไม่ครบ กรุณาไปตั้งค่าเอกสารก่อน':data.status==='open'?'ปีนี้เปิดแล้ว การแก้ผู้ลงนามให้ทำที่ตั้งค่าเอกสาร':data.reviewReady?'ข้อมูลตรงกับที่เตรียมไว้ ตรวจทานแล้วจึงยืนยันเปิดปี':'กดใช้ข้อมูลนี้เตรียมเปิดปี เพื่อยืนยันข้อมูลผู้ลงนามชุดปัจจุบัน';
  const state={unprepared:'ยังไม่เตรียมข้อมูล',draft:'บันทึกข้อมูลเตรียมเปิดปีแล้ว',open:'เปิดปีแล้ว'}[data.status];
  status.textContent=`ปีการศึกษา ${data.year} · ${state}${data.openedBy?' · เปิดโดย '+data.openedBy:''}${!data.canManage?' · ดูข้อมูลได้ จัดการได้เฉพาะหัวหน้าสตาฟหรือเหรัญญิกของปีนั้น':''}`;
 }
 async function run(action){
  if(busy)return;
  if(!year.reportValidity()||!/^2[5-9]\d{2}$/.test(year.value)){status.textContent='กรุณาระบุปีการศึกษา พ.ศ. 4 หลัก';return;}
  const user=currentUser();if(!user){status.textContent='กรุณาเข้าสู่ระบบก่อน';return;}
  const selected=year.value,version=++generation;
  // Capture enabled form values before disabling the controls.
  const payload={action,year:selected,...(action==='get'?{}:{version:record?.version}),...(action==='prepare'?{revision:record?.revision}:{}),...(action==='open'?{reviewed:reviewed.checked}:{})};
  busy=true;controls();status.textContent=action==='get'?'กำลังโหลดข้อมูลปี...':'กำลังบันทึก...';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const token=await user.getIdToken();
   if(version!==generation||user.uid!==currentUser()?.uid)return;
   const projectId=window.sgcuAuth.auth.app.options.projectId;
   const endpoint=window.sgcuMeetingEmulator?'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/academicYears':`https://asia-southeast1-${projectId}.cloudfunctions.net/academicYears`;
   const response=await (globalThis.sgcuMigrationFetch || fetch)(endpoint,{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const data=await response.json();
   if(version!==generation||user.uid!==currentUser()?.uid||year.value!==selected)return;
   if(!response.ok)throw Error(data.error||'ทำรายการไม่สำเร็จ');
   render(data);
  }catch(error){if(version===generation){status.textContent=error.name==='AbortError'?'ยังยืนยันผลไม่ได้ กรุณาโหลดข้อมูลปีเพื่อตรวจสอบก่อนทำรายการซ้ำ':error.message;reviewed.checked=false;}}
  finally{clearTimeout(timer);if(version===generation){busy=false;controls();}}
 }
 load.addEventListener('click',()=>void run('get'));
 year.addEventListener('input',()=>{clear();status.textContent='เลือกปีแล้วโหลดข้อมูล';});
 edit.addEventListener('click',()=>{sessionStorage.setItem('sgcu:document-signer-year',year.value);window.sgcuProjectHub?.select('documents');});
 form.addEventListener('submit',event=>{event.preventDefault();if(record?.canManage&&complete())void run('prepare');});
 reviewed.addEventListener('change',controls);
 open.addEventListener('click',()=>{
  if(!record?.canManage||record.status!=='draft'||!record.reviewReady||!reviewed.checked)return;
  if(window.confirm(`เปิดปีการศึกษา ${record.year} ด้วยข้อมูลที่ตรวจแล้ว? งานและสิทธิ์ปีเก่าจะไม่ถูกย้าย`))void run('open');
 });
 window.sgcuAuth?.onAuthStateChanged?.(window.sgcuAuth.auth,()=>{busy=false;clear();status.textContent='เลือกปีแล้วโหลดข้อมูล';});
 window.addEventListener('sgcu:document-signers-updated',e=>{if(e.detail?.year===year.value){clear();status.textContent='ผู้ลงนามเปลี่ยนแล้ว กรุณาโหลดข้อมูลปีใหม่';}});
 window.addEventListener('sgcu:system-admin-updated',()=>{busy=false;clear();status.textContent='สิทธิ์อาจเปลี่ยน กรุณาโหลดข้อมูลปีใหม่';});
 controls();
})();
