(async()=>{
 const $=id=>document.getElementById(id),role=$('fullPreviewRole'),pages=$('fullPreviewPage'),status=$('fullPreviewStatus');
 const accounts=await(await fetch('/preview/accounts')).json();
 const views=[...document.querySelectorAll('.page-view[data-page]')];
 for(const view of views){const option=document.createElement('option');option.value=view.dataset.page;option.textContent=view.querySelector('.page-title,h1,h2')?.textContent.trim()||view.dataset.page;pages.append(option);}
 const wait=async predicate=>{for(let i=0;i<200;i++){if(predicate())return;await new Promise(r=>setTimeout(r,100));}throw Error('เว็บทดสอบยังโหลดไม่ครบ กรุณารีโหลดหน้า');};
 async function choose(){
  role.disabled=true;
  document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
  document.querySelectorAll('.modal.show .modal-close').forEach(button=>button.click());
  try{
   status.textContent='กำลังสลับบัญชีทดสอบ…';await wait(()=>window.sgcuAuth?.signInWithEmailAndPassword);
   const a=window.sgcuAuth;await a.signOut(a.auth);
   if(role.value!=='guest'){
    const account=accounts[role.value];
    // Skip the consent prompt only for isolated demo accounts in the local preview.
    if (!['127.0.0.1','localhost'].includes(location.hostname) || !a.auth.app.options.projectId.startsWith('demo-')) throw Error('ต้องใช้ระบบจำลองในเครื่องเท่านั้น');
    for (const subject of [`uid:${account.uid}`,`email:${account.email}`]) {
      sessionStorage.setItem(`globalServiceConsent-v4-privacy-v4:${subject}`,'accepted');
      localStorage.setItem(`globalServiceConsent-persistent-v4-privacy-v4:${subject}`,'accepted');
    }
    await a.signInWithEmailAndPassword(a.auth,account.email,account.password);
    await wait(()=>window.sgcuLoginProfileState?.authEmail===account.email&&window.sgcuLoginProfileState?.isComplete&&!window.sgcuLoginProfileState?.isLoading);
    if(['admin','head68','head69','member'].includes(role.value))await wait(()=>window.sgcuCurrentUserHasStaffAccess===true);
   }
   status.textContent=role.value==='guest'?'ยังไม่เข้าสู่ระบบ':accounts[role.value].label+' · ข้อมูลจำลอง';
   await window.sgcuTourNavigation?.setMode(['admin','head68','head69'].includes(role.value)?'staff':'normal');
   await window.sgcuTourNavigation?.navigate('account-work');
  }catch(error){status.textContent=error.message;}finally{role.disabled=false;}
 }
 role.addEventListener('change',choose);
 pages.addEventListener('change',async()=>{const target=pages.value;await window.sgcuTourNavigation?.setMode(target.endsWith('-staff')||['staff-manage','staff-approval'].includes(target)?'staff':'normal');if(typeof isNavPageVisible==='function'&&!isNavPageVisible(target)){await window.sgcuTourNavigation?.setMode(window.sgcuTourAccount?.().mode==='staff'?'normal':'staff');}await window.sgcuTourNavigation?.navigate(target);if(document.querySelector('.page-view.active')?.dataset.page!==target)status.textContent='บัญชีนี้เปิดหน้านี้ไม่ได้ ลองเลือกแอดมินหรือเปลี่ยนโหมดทั่วไป/สตาฟ';});
 window.addEventListener('sgcu:page-active',event=>{pages.value=event.detail?.page||'';});
 await choose();
 if(new URLSearchParams(location.search).get('page')==='retention-admin-staff'&&role.value==='admin'){
   await window.sgcuTourNavigation?.navigate('retention-admin-staff');
   if(new URLSearchParams(location.search).get('tab')==='history')$('retentionHistoryTab').click();
   if(new URLSearchParams(location.search).get('tab')==='records')$('retentionRecordsTab').click();
 }
})();
