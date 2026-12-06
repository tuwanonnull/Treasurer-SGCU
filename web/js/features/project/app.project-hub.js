/* Shared navigation only; project API and signer write permissions remain independent. */
(function(){
 const root=document.querySelector('[data-page="project-live-staff"].page-view');if(!root)return;
 const tabs=[...root.querySelectorAll('[data-project-hub-tab]')];let selected='projects';
 // This local code only prevents accidental data loading; API permissions stay unchanged.
 const entry=root.querySelector('[data-project-hub-entry]');
 const digits=[...root.querySelectorAll('[data-project-hub-digit]')];
 const entryMessage=root.querySelector('#projectHubEntryMessage');
 let unlocked=false,currentUid=window.sgcuAuth?.auth?.currentUser?.uid || null;
 const canUseProjects=()=>((globalThis.SGCU_APP_CONFIG?.projectLive?.recordV2===true && !!window.sgcuAuth?.auth?.currentUser) || ((window.sgcuAuth?.auth?.currentUser?.email||'').toLowerCase()==='6534324223@student.chula.ac.th' || window.sgcuSystemAdminAccess?.isAdmin())) && globalThis.SGCU_APP_CONFIG?.projectLive?.enabled!==false;
 const canEditDocuments=()=>typeof isHeadStaffProfile==='function' && typeof staffAuthUser!=='undefined' && isHeadStaffProfile(staffAuthUser);
 function select(name,notify=true){
  selected=name==='projects'&&!canUseProjects()?'documents':name;
  entry.hidden=selected!=='projects' || unlocked;root.querySelector('[data-project-hub-navigation]').hidden=false;
  for(const tab of tabs){const active=tab.dataset.projectHubTab===selected;tab.hidden=tab.dataset.projectHubTab==='projects'&&!canUseProjects();tab.classList.toggle('is-active',active);tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;}
  for(const panel of root.querySelectorAll('[data-project-hub-panel]'))panel.hidden=panel.dataset.projectHubPanel!==selected || (selected==='projects' && !unlocked);
  if(notify && (selected==='documents' || unlocked))window.dispatchEvent(new CustomEvent('sgcu:project-hub-tab',{detail:{tab:selected}}));
 }
 tabs.forEach(tab=>{tab.onclick=()=>select(tab.dataset.projectHubTab);tab.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const visible=tabs.filter(t=>!t.hidden),index=visible.indexOf(tab);const next=e.key==='Home'?visible[0]:e.key==='End'?visible.at(-1):visible[(index+(e.key==='ArrowRight'?1:visible.length-1))%visible.length];select(next.dataset.projectHubTab);next.focus();};});
 function clearError(){entryMessage.textContent='';digits.forEach(input=>input.removeAttribute('aria-invalid'));}
 function resetCode(){digits.forEach(input=>input.value='');clearError();}
 function fillDigits(value,index){
  const numbers=value.replace(/[^0-9]/g,'').slice(0,6-index);
  if(!numbers){digits[index].value='';return;}
  [...numbers].forEach((number,offset)=>digits[index+offset].value=number);
  digits[Math.min(index+numbers.length,5)].focus();
 }
 digits.forEach((input,index)=>{
  input.addEventListener('focus',()=>input.select());
  input.addEventListener('input',()=>{clearError();fillDigits(input.value,index);});
  input.addEventListener('paste',event=>{event.preventDefault();clearError();fillDigits(event.clipboardData.getData('text'),index);});
  input.addEventListener('keydown',event=>{
   if(event.key==='Backspace' && !input.value && index>0){event.preventDefault();digits[index-1].value='';digits[index-1].focus();clearError();}
   if(event.key==='ArrowLeft' && index>0){event.preventDefault();digits[index-1].focus();}
   if(event.key==='ArrowRight' && index<5){event.preventDefault();digits[index+1].focus();}
  });
 });
 entry.addEventListener('submit',event=>{
  event.preventDefault();
  if(digits.map(input=>input.value).join('')!==String(globalThis.SGCU_APP_CONFIG?.projectLive?.entryCode ?? '002568')){
   entryMessage.textContent='รหัสไม่ถูกต้อง กรุณาลองอีกครั้ง';digits.forEach(input=>input.setAttribute('aria-invalid','true'));digits[0].focus();return;
  }
  unlocked=true;resetCode();select(selected);
  tabs.find(tab=>tab.dataset.projectHubTab===selected)?.focus();
 });
 window.sgcuProjectHub={get unlocked(){return unlocked;},canUseProjects,canEditDocuments,get selected(){return selected;},select};
 window.addEventListener('sgcu:page-active',e=>{if(e.detail?.page==='project-live-staff'){select(selected,false);window.sgcuDocumentSigners?.refreshPermissions?.();}});
 window.sgcuAuth?.onAuthStateChanged(window.sgcuAuth.auth,user=>{const uid=user?.uid||null;if(uid!==currentUid){currentUid=uid;unlocked=false;resetCode();}select(selected,false);});select(selected,false);
})();
