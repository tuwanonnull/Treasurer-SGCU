// Frozen old-client compatibility fixture; never served as the production editor.
/* Year-scoped signer settings. All permissions are enforced by the server. */
(function initDocumentSignerSettings(){
 const $=id=>document.getElementById(id),form=$('documentSignerSettingsForm');
 if(!form||form.dataset.signersMounted)return;form.dataset.signersMounted='true';
 const year=$('documentSignerAcademicYear'),save=$('documentSignerSaveBtn'),reload=$('documentSignerReload'),message=$('documentSignerSettingsMessage');
 const fields={viceRectorName:$('documentSignerViceRectorName'),treasurerName:$('documentSignerTreasurerName'),treasurerPhone:$('documentSignerTreasurerPhone'),presidentName:$('documentSignerPresidentName')};
 let loaded=null,busy=false,generation=0;
 const user=()=>window.sgcuAuth?.auth?.currentUser;
 const visible=()=>!window.sgcuProjectHub||window.sgcuProjectHub.selected==='documents';
 function controls(){
  year.disabled=busy;reload.disabled=busy;
  form.querySelectorAll('input:not(#documentSignerAcademicYear)').forEach(el=>el.disabled=busy||!loaded?.canManage||loaded.year!==year.value);
  save.disabled=busy||!loaded?.canManage||loaded.year!==year.value;
 }
 function fill(row){
  for(const [key,input] of Object.entries(fields))input.value=row?.[key]||'';
  form.querySelectorAll('[name="documentApprovalMeetingBody"]').forEach(input=>{input.checked=input.value===row?.approvalMeetingBody;input.closest('label')?.classList.toggle('is-active',input.checked)});
 }
 function reset(){generation++;busy=false;loaded=null;fill(null);controls();}
 async function run(action){
  if(busy||!user()||!/^2[5-9]\d{2}$/.test(year.value)){message.textContent='กรุณาเข้าสู่ระบบและเลือกปีการศึกษา พ.ศ. 4 หลัก';return;}
  if(action==='saveSigners'&&(!loaded?.canManage||loaded.year!==year.value||!form.reportValidity()))return;
  const current=user(),selected=year.value,version=++generation;
  const signers=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value.trim()]));
  signers.approvalMeetingBody=form.querySelector('[name="documentApprovalMeetingBody"]:checked')?.value||'';
  const payload={action,year:selected,...(action==='saveSigners'?{revision:loaded.revision,signers}:{})};
  busy=true;controls();message.textContent=action==='getSigners'?'กำลังโหลดผู้ลงนามของปีนี้...':'กำลังบันทึก...';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const token=await current.getIdToken();if(version!==generation||user()?.uid!==current.uid)return;
   const projectId=window.sgcuAuth.auth.app.options.projectId;
   const endpoint=window.sgcuMeetingEmulator?'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/academicYears':`https://asia-southeast1-${projectId}.cloudfunctions.net/academicYears`;
   const response=await fetch(endpoint,{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const data=await response.json();if(version!==generation||user()?.uid!==current.uid||year.value!==selected)return;
   if(!response.ok)throw Error(data.error||'บันทึกไม่สำเร็จ');
   loaded=data;fill(data.signers);
   if(action==='saveSigners')window.dispatchEvent(new CustomEvent('sgcu:document-signers-updated',{detail:{year:selected}}));
   const rows={...(globalThis.SGCU_APP_CONFIG?.documents?.signersByAcademicYear||{})};
   if(data.signers)rows[selected]=data.signers;else delete rows[selected];
   if(!globalThis.SGCU_APP_CONFIG)globalThis.SGCU_APP_CONFIG={};
   if(!globalThis.SGCU_APP_CONFIG.documents)globalThis.SGCU_APP_CONFIG.documents={};
   globalThis.SGCU_APP_CONFIG.documents.signersByAcademicYear=rows;
   message.textContent=(action==='saveSigners'?`บันทึกผู้ลงนามปี ${selected} แล้ว`:data.signers?`กำลังแสดงผู้ลงนามปี ${selected}`:`ยังไม่มีผู้ลงนามของปี ${selected} กรุณาตั้งค่าก่อนออกเอกสาร`)+(data.canManage?'':' · ดูได้อย่างเดียว คุณไม่มีสิทธิ์แก้ไขปีนี้');
  }catch(error){if(version===generation){loaded=null;message.textContent=error.name==='AbortError'?'ยังยืนยันผลไม่ได้ กรุณาโหลดข้อมูลอีกครั้งก่อนบันทึกซ้ำ':error.message;}}
  finally{clearTimeout(timer);if(version===generation){busy=false;controls();}}
 }
 year.value='2568';
 function consumeRequestedYear(){const requested=sessionStorage.getItem('sgcu:document-signer-year');if(!/^2[5-9]\d{2}$/.test(requested||''))return false;sessionStorage.removeItem('sgcu:document-signer-year');reset();year.value=requested;window.sgcuProjectHub?.select('documents');return true;}
 consumeRequestedYear();
 year.addEventListener('input',()=>{reset();message.textContent='เลือกปีแล้วกดโหลดข้อมูลปี';});
 year.addEventListener('change',()=>void run('getSigners'));
 reload.addEventListener('click',()=>void run('getSigners'));
 form.addEventListener('submit',event=>{event.preventDefault();void run('saveSigners')});
 form.querySelectorAll('[name="documentApprovalMeetingBody"]').forEach(input=>input.addEventListener('change',()=>{form.querySelectorAll('[name="documentApprovalMeetingBody"]').forEach(r=>r.closest('label')?.classList.toggle('is-active',r.checked))}));
 function reloadIfVisible(){reset();if(visible())void run('getSigners');}
 window.sgcuDocumentSigners={refreshPermissions:controls};
 window.addEventListener('sgcu:system-admin-updated',reloadIfVisible);
 window.sgcuAuth?.onAuthStateChanged?.(window.sgcuAuth.auth,reloadIfVisible);
 window.addEventListener('sgcu:project-hub-tab',e=>{if(e.detail?.tab==='documents')void run('getSigners')});
 window.addEventListener('sgcu:page-active',e=>{if(e.detail?.page==='project-live-staff'){const requested=consumeRequestedYear();if(requested||visible())void run('getSigners')}});
 controls();if(visible())void run('getSigners');
})();
