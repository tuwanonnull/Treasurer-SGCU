(function () {
 const $=id=>document.getElementById(id),panel=$('academicYearPanel');
 if(!panel||panel.dataset.mounted)return;panel.dataset.mounted='true';
 const year=$('academicYearValue'),load=$('academicYearLoad'),form=$('academicYearForm'),status=$('academicYearStatus'),save=$('academicYearSave'),openControls=$('academicYearOpenControls'),reviewed=$('academicYearReviewed'),open=$('academicYearOpen');
 let record=null,busy=false,generation=0,dirty=false;
 const currentUser=()=>window.sgcuAuth?.auth?.currentUser;
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
 year.value=String(Number(parts.year)+543-(Number(parts.month)<6?1:0));
 function controls(){
  year.disabled=load.disabled=busy;
  form.hidden=!record;
  form.querySelectorAll('input,select,button').forEach(el=>el.disabled=busy||!record?.canManage||record.status==='open');
  openControls.hidden=!record?.canManage||record.status!=='draft';
  reviewed.disabled=busy||dirty;open.disabled=busy||dirty||!reviewed.checked;
 }
 function clear(){generation++;record=null;dirty=false;reviewed.checked=false;form.reset();controls();}
 function render(data){
  record=data;dirty=false;reviewed.checked=false;
  for(const input of form.querySelectorAll('[name]'))input.value=data.signers?.[input.name]||'';
  const state={unprepared:'ยังไม่เตรียมข้อมูล',draft:'บันทึกข้อมูลเตรียมเปิดปีแล้ว',open:'เปิดปีแล้ว'}[data.status];
  status.textContent=`ปีการศึกษา ${data.year} · ${state}${data.openedBy?' · เปิดโดย '+data.openedBy:''}${!data.canManage?' · ดูข้อมูลได้ จัดการได้เฉพาะหัวหน้าสตาฟหรือเหรัญญิกของปีนั้น':''}`;
 }
 async function run(action){
  if(busy)return;
  if(!year.reportValidity()||!/^2[5-9]\d{2}$/.test(year.value)){status.textContent='กรุณาระบุปีการศึกษา พ.ศ. 4 หลัก';return;}
  const user=currentUser();if(!user){status.textContent='กรุณาเข้าสู่ระบบก่อน';return;}
  const selected=year.value,version=++generation;
  // Capture enabled form values before disabling the controls.
  const payload={action,year:selected,...(action==='get'?{}:{version:record?.version}),...(action==='saveDraft'?{signers:Object.fromEntries(new FormData(form))}:{}),...(action==='open'?{reviewed:reviewed.checked}:{})};
  busy=true;controls();status.textContent=action==='get'?'กำลังโหลดข้อมูลปี...':'กำลังบันทึก...';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const token=await user.getIdToken();
   if(version!==generation||user.uid!==currentUser()?.uid)return;
   const projectId=window.sgcuAuth.auth.app.options.projectId;
   const endpoint=window.sgcuMeetingEmulator?'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/academicYears':`https://asia-southeast1-${projectId}.cloudfunctions.net/academicYears`;
   const response=await fetch(endpoint,{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const data=await response.json();
   if(version!==generation||user.uid!==currentUser()?.uid||year.value!==selected)return;
   if(!response.ok)throw Error(data.error||'ทำรายการไม่สำเร็จ');
   render(data);
  }catch(error){if(version===generation){status.textContent=error.name==='AbortError'?'ยังยืนยันผลไม่ได้ กรุณาโหลดข้อมูลปีเพื่อตรวจสอบก่อนทำรายการซ้ำ':error.message;reviewed.checked=false;}}
  finally{clearTimeout(timer);if(version===generation){busy=false;controls();}}
 }
 load.addEventListener('click',()=>void run('get'));
 year.addEventListener('input',()=>{clear();status.textContent='เลือกปีแล้วโหลดข้อมูล';});
 form.addEventListener('input',()=>{dirty=true;reviewed.checked=false;controls();});
 form.addEventListener('submit',event=>{event.preventDefault();if(record?.canManage&&form.reportValidity())void run('saveDraft');});
 reviewed.addEventListener('change',controls);
 open.addEventListener('click',()=>{
  if(!record?.canManage||record.status!=='draft'||dirty||!reviewed.checked)return;
  if(window.confirm(`เปิดปีการศึกษา ${record.year} ด้วยข้อมูลที่ตรวจแล้ว? งานและสิทธิ์ปีเก่าจะไม่ถูกย้าย`))void run('open');
 });
 window.sgcuAuth?.onAuthStateChanged?.(window.sgcuAuth.auth,()=>{busy=false;clear();status.textContent='เลือกปีแล้วโหลดข้อมูล';});
 window.addEventListener('sgcu:system-admin-updated',()=>{busy=false;clear();status.textContent='สิทธิ์อาจเปลี่ยน กรุณาโหลดข้อมูลปีใหม่';});
 controls();
})();
