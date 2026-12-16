/* Year-scoped document signers. Writes are authorized and revision-checked by the server. */
(function initDocumentSignerSettings(){
 const $=id=>document.getElementById(id);
 const existing=$('documentSignerSettingsForm');if(!existing||existing.dataset.signersMounted)return;existing.dataset.signersMounted='true';
 const signerNameKeys=['viceRectorName','presidentName','treasurerName'];
 const composeSignerName=parts=>[String(parts?.prefix||'').trim()+String(parts?.firstName||'').trim(),String(parts?.lastName||'').trim()].filter(Boolean).join(' ');
 const user=()=>window.sgcuAuth?.auth?.currentUser;
 const visible=()=>!window.sgcuProjectHub||window.sgcuProjectHub.selected==='documents';
 const endpoint=()=>window.sgcuMeetingEmulator?'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/academicYears':`https://asia-southeast1-${window.sgcuAuth.auth.app.options.projectId}.cloudfunctions.net/academicYears`;
 const form=$('documentSignerSettingsForm'),year=$('documentSignerAcademicYear'),message=$('documentSignerSettingsMessage');
 year.type='number';year.min='2500';year.max='2999';year.step='1';year.required=true;year.inputMode='numeric';
 const panel=form.closest('.document-signer-settings-panel');panel.classList.add('signer-workspace');
 const grid=form.querySelector('.document-signer-settings-grid'),toolbar=document.createElement('div'),editor=document.createElement('section'),footer=document.createElement('div');
 toolbar.className='signer-year-toolbar';editor.className='signer-editor';footer.className='signer-footer';
 const badge=document.createElement('span');badge.id='signerYearBadge';badge.className='signer-year-badge';badge.setAttribute('role','status');
 const yearField=form.querySelector('.document-signer-year-field');yearField.querySelector('label').textContent='ปีการศึกษา (พ.ศ.)';
 toolbar.append(yearField,$('documentSignerReload'),badge);
 const heading=document.createElement('h4');heading.className='signer-editor-title';heading.textContent='ผู้ลงนาม';
 const caption=document.createElement('p');caption.className='signer-editor-caption';caption.textContent='ระบุชื่อ–นามสกุลพร้อมคำนำหน้าตามที่ต้องการให้ปรากฏในเอกสาร';
 const actions=form.querySelector('.document-signer-actions');footer.append(message,$('documentSignerSaveBtn'));actions.remove();
 editor.append(heading,caption,grid);
 form.prepend(toolbar);form.append(editor,footer);
 const header=panel.querySelector('.project-staff-ops-section-head'),title=header.querySelector('.panel-title'),titleLine=document.createElement('div');titleLine.className='signer-title-line';title.before(titleLine);titleLine.append(title,badge);header.append(toolbar);
 panel.querySelector('.panel-title').textContent='ผู้ลงนามเอกสารรายปี';
 panel.querySelector('.project-staff-ops-section-head .section-text-sm').textContent='จัดการรายชื่อที่ใช้ในเอกสาร แยกตามปีการศึกษาของโครงการ';
 form.querySelector('label[for="documentSignerViceRectorName"]').textContent='รองอธิการบดี';
 form.querySelector('label[for="documentSignerPresidentName"]').textContent='นายกสโมสรนิสิต';
 form.querySelector('label[for="documentSignerTreasurerName"]').textContent='เหรัญญิก';
 form.querySelector('label[for="documentSignerTreasurerPhone"]').textContent='เบอร์โทรเหรัญญิก';
 form.querySelector('.document-signer-meeting-field legend').textContent='ที่ประชุมอนุมัติกิจกรรม';
 form.querySelectorAll('[name=documentApprovalMeetingBody]').forEach(input=>{input.hidden=false;input.required=true;});
 const retry=$('documentSignerReload');retry.textContent='ลองอีกครั้ง';retry.hidden=true;
 const fields={viceRectorName:$('documentSignerViceRectorName'),presidentName:$('documentSignerPresidentName'),treasurerName:$('documentSignerTreasurerName'),treasurerPhone:$('documentSignerTreasurerPhone')};
 const nameEditors={};
 caption.textContent='กรอกยศและคำนำหน้าเมื่อมี พร้อมตรวจชื่อเต็มก่อนบันทึก';
 const prefixList=document.createElement('datalist');prefixList.id='signerPrefixOptions';
 for(const value of ['นาย','นาง','นางสาว','ดร.','ศ. ดร.','รศ. ดร.','ผศ. ดร.','นพ.','พญ.']){const option=document.createElement('option');option.value=value;prefixList.append(option);}
 form.append(prefixList);
 for(const key of signerNameKeys){
  const full=fields[key],container=full.parentElement,role=container.querySelector('label').textContent;
  const group=document.createElement('section');group.className='signer-person';group.dataset.nameKey=key;group.setAttribute('role','group');
  const legend=document.createElement('h5');legend.className='signer-role-heading';legend.id=full.id+'_heading';legend.textContent=role;group.setAttribute('aria-labelledby',legend.id);group.append(legend);
  const body=document.createElement('div');body.className='signer-person-body';group.append(body);
  const partsRow=document.createElement('div');partsRow.className='signer-name-parts';
  const inputs={};
  for(const [part,labelText] of [['prefix','ยศ / คำนำหน้า'],['firstName','ชื่อ'],['lastName','นามสกุล']]){
   const field=document.createElement('div'),label=document.createElement('label'),input=document.createElement('input');
   input.id=full.id+'_'+part;input.className='login-input';input.type='text';input.maxLength=part==='prefix'?80:100;input.autocomplete='off';label.className='login-label';label.htmlFor=input.id;label.textContent=labelText;
   if(part==='prefix'){input.setAttribute('list',prefixList.id);input.placeholder='ไม่ระบุได้';}else input.required=true;
   field.append(label,input);partsRow.append(field);inputs[part]=input;
  }
  const preview=document.createElement('p');preview.className='signer-name-preview';
  const previewLabel=document.createElement('span');previewLabel.textContent='ชื่อในเอกสาร';const output=document.createElement('output');output.id=full.id+'_preview';preview.append(previewLabel,output);
  const legacy=document.createElement('div');legacy.className='signer-legacy-name';legacy.hidden=true;
  const note=document.createElement('span');note.textContent='ข้อมูลเดิมบันทึกเป็นชื่อเต็ม';const edit=document.createElement('button');edit.type='button';edit.className='btn-ghost signer-name-edit';edit.textContent='แก้แบบแยกช่อง';legacy.append(note,edit);
  container.replaceWith(group);full.type='hidden';full.required=false;body.append(full,legacy,partsRow,preview);
  let retainedParts=null;
  const getParts=()=>retainedParts||Object.fromEntries(Object.entries(inputs).map(([part,input])=>[part,input.value.trim()]));
  const sync=()=>{retainedParts=null;full.value=composeSignerName(getParts());output.textContent=full.value||'ชื่อเต็มจะแสดงที่นี่';inputs.firstName.setCustomValidity(full.value.length>160?'ชื่อเต็มต้องไม่เกิน 160 ตัวอักษร':'');};
  function fill(value,parts){
   const structured=parts&&composeSignerName(parts)===value;
   retainedParts=structured?parts:null;
   const old=!!value&&!structured;legacy.hidden=!old;partsRow.hidden=old;
   for(const [part,input] of Object.entries(inputs)){input.value=structured?(part==='prefix'?(parts.prefix||''):parts[part]||''):'';input.required=!old&&(part==='firstName'||part==='lastName');input.setCustomValidity('');}
   full.value=value||'';output.textContent=value||'ชื่อเต็มจะแสดงที่นี่';
  }
  edit.onclick=()=>{legacy.hidden=true;partsRow.hidden=false;inputs.firstName.required=inputs.lastName.required=true;sync();inputs.firstName.focus();inputs.firstName.dispatchEvent(new Event('input',{bubbles:true}));};
  partsRow.addEventListener('input',sync);
  nameEditors[key]={fill,getParts,partsRow};
 }
 const phoneField=fields.treasurerPhone.parentElement;phoneField.classList.add('signer-phone-field');const treasurerBody=nameEditors.treasurerName.partsRow.parentElement,meta=document.createElement('div');meta.className='signer-person-meta';meta.append(treasurerBody.querySelector('.signer-name-preview'),phoneField);treasurerBody.append(meta);
 const skeleton=document.createElement('div');skeleton.className='signer-loading-skeleton';skeleton.hidden=true;skeleton.setAttribute('aria-hidden','true');
 const skeletonLine=kind=>`<span class="signer-skeleton-block signer-skeleton-${kind}"></span>`;
 skeleton.innerHTML=skeletonLine('title')+skeletonLine('caption')+signerNameKeys.map(key=>`<div class="signer-skeleton-person">${skeletonLine('role')}<div><div class="signer-name-parts">${Array.from({length:3},()=>`<div>${skeletonLine('label')}${skeletonLine('input')}</div>`).join('')}</div>${skeletonLine('preview')}${key==='treasurerName'?skeletonLine('phone'):''}</div></div>`).join('')+skeletonLine('label')+`<div class="signer-skeleton-options">${skeletonLine('input')}${skeletonLine('input')}</div><div class="signer-skeleton-footer">${skeletonLine('button')}</div>`;
 editor.before(skeleton);
 let loaded=null,busy=false,loading=false,dirty=false,failure='',generation=0,identity=user()?.uid||null;
 function controls(){
  year.disabled=retry.disabled=busy;retry.hidden=!failure;
  const matching=!!user()&&loaded?.year===year.value;skeleton.hidden=!loading;form.setAttribute('aria-busy',String(busy));editor.hidden=loading||!matching;footer.hidden=loading||!matching;
  form.querySelectorAll('input:not(#documentSignerAcademicYear),.signer-name-edit').forEach(el=>el.disabled=busy||!matching||!loaded?.canManage);
  $('documentSignerSaveBtn').disabled=busy||!matching||!loaded?.canManage||!dirty;
  $('documentSignerSaveBtn').textContent=busy?'กำลังดำเนินการ...':`บันทึกผู้ลงนามปี ${loaded?.year||year.value}`;
  badge.textContent=failure|| (busy?'กำลังโหลด…':!matching?'เลือกปีการศึกษา':!loaded.canManage?'ดูได้อย่างเดียว':dirty?'ยังไม่บันทึก':loaded.signers?'บันทึกแล้ว':'ยังไม่มีผู้ลงนาม');
  badge.dataset.state=dirty?'dirty':loaded?.signers?'saved':'empty';
 }
 function clear(){generation++;busy=false;loading=false;dirty=false;failure='';loaded=null;Object.values(fields).forEach(el=>el.value='');Object.values(nameEditors).forEach(editor=>editor.fill('',null));form.querySelectorAll('[name=documentApprovalMeetingBody]').forEach(el=>{el.checked=false;el.closest('label').classList.remove('is-active');});controls();}
 async function run(action){
  if(busy)return;
  if(!user()){message.textContent='กรุณาเข้าสู่ระบบก่อน';controls();return;}
  if(!/^2[5-9]\d{2}$/.test(year.value)){failure='กรุณาเลือกปีการศึกษา พ.ศ. 4 หลัก';controls();return;}
  if(action==='saveSigners'&&(!loaded?.canManage||loaded.year!==year.value||!form.reportValidity()))return;
  if(action==='getSigners'&&dirty&&!confirm('เปลี่ยนปีและละทิ้งข้อมูลผู้ลงนามที่ยังไม่บันทึก?')){year.value=loaded.year;year.setCustomValidity('');controls();return;}
  const selected=year.value,currentUser=user(),seq=++generation;
  const signers={...Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value.trim()])),approvalMeetingBody:form.querySelector('[name=documentApprovalMeetingBody]:checked')?.value||''};
  const payload={action,year:selected,...(action==='saveSigners'?{revision:loaded.revision,signers,nameParts:Object.fromEntries(Object.entries(nameEditors).filter(([,editor])=>!editor.partsRow.hidden).map(([key,editor])=>[key,editor.getParts()]))}:{})};
  failure='';busy=true;loading=action==='getSigners';controls();message.textContent='กำลังดำเนินการ...';
  const current=()=>seq===generation&&currentUser.uid===user()?.uid&&selected===year.value;
  try{
   const token=await currentUser.getIdToken();if(!current())return;
   const response=await (globalThis.sgcuMigrationFetch || fetch)(endpoint(),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
   const data=await response.json();if(!current())return;if(!response.ok)throw Error(data.error);
   loaded=data;dirty=false;
   if(!globalThis.SGCU_APP_CONFIG)globalThis.SGCU_APP_CONFIG={};
   const config=globalThis.SGCU_APP_CONFIG;config.documents??={};config.documents.signersByAcademicYear??={};
   if(data.signers)config.documents.signersByAcademicYear[selected]=data.signers;else delete config.documents.signersByAcademicYear[selected];
   if(action==='saveSigners')window.dispatchEvent(new CustomEvent('sgcu:document-signers-updated',{detail:{year:selected}}));
   heading.textContent=`ผู้ลงนามปีการศึกษา ${selected}`;
   for(const [key,input] of Object.entries(fields))input.value=data.signers?.[key]||'';
   for(const [key,editor] of Object.entries(nameEditors))editor.fill(data.signers?.[key]||'',data.nameParts?.[key]);
   form.querySelectorAll('[name=documentApprovalMeetingBody]').forEach(el=>{el.checked=el.value===(data.signers?.approvalMeetingBody||'สภานิสิต');el.closest('label').classList.toggle('is-active',el.checked);});
   message.textContent=(action==='saveSigners'?`บันทึกผู้ลงนามปี ${selected} แล้ว`:data.signers?`ผู้ลงนามปี ${selected}`:`ยังไม่มีผู้ลงนามของปี ${selected}`)+(data.canManage?'':' · ดูได้อย่างเดียว');
  }catch(error){if(current()){if(action==='getSigners')loaded=null;failure=error.name==='TimeoutError'?'ยังยืนยันผลไม่ได้ กรุณาโหลดข้อมูลอีกครั้งเพื่อตรวจสอบ':error.message;message.textContent=failure;}}
  finally{if(current()){busy=false;loading=false;controls();}}
 }
 const date=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
 year.value=String(Number(date.year)+543-(Number(date.month)<6?1:0));
 year.oninput=()=>{failure='';year.setCustomValidity('');controls();};
 const commitYear=()=>{if(busy)return;if(!/^2[5-9]\d{2}$/.test(year.value)){failure='กรอกปี พ.ศ. 2500–2999';year.setCustomValidity(failure);controls();year.reportValidity();return;}year.setCustomValidity('');if(loaded?.year===year.value){controls();return;}void run('getSigners');};
 year.onchange=commitYear;year.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();commitYear();}};
 $('documentSignerReload').onclick=()=>void run('getSigners');
 form.onsubmit=e=>{e.preventDefault();void run('saveSigners');};
 form.addEventListener('input',e=>{if(e.target===year)return;dirty=true;message.textContent='มีการเปลี่ยนแปลงที่ยังไม่บันทึก';controls();});
 form.addEventListener('change',()=>form.querySelectorAll('[name=documentApprovalMeetingBody]').forEach(el=>el.closest('label').classList.toggle('is-active',el.checked)));
 async function refreshPermissions(){
  if(!visible()||busy||!user())return;
  if(!loaded){void run('getSigners');return;}
  const uid=user().uid,seq=generation,selected=loaded.year;
  try{
   const token=await user().getIdToken();if(uid!==user()?.uid||seq!==generation)return;
   const response=await (globalThis.sgcuMigrationFetch || fetch)(endpoint(),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'getSigners',year:selected}),signal:AbortSignal.timeout(15000)});
   const data=await response.json();if(uid!==user()?.uid||seq!==generation||loaded?.year!==selected)return;
   loaded.canManage=response.ok&&data.canManage;
   if(!response.ok)message.textContent=data.error||'ตรวจสอบสิทธิ์ไม่สำเร็จ';
   else if(!data.canManage)message.textContent='ดูได้อย่างเดียว คุณไม่มีสิทธิ์แก้ไขปีนี้';
   controls();
  }catch{if(uid===user()?.uid&&seq===generation&&loaded){loaded.canManage=false;message.textContent='ตรวจสอบสิทธิ์ไม่สำเร็จ กรุณาลองโหลดข้อมูลอีกครั้ง';failure=message.textContent;controls();}}
 }
 function authChanged(){const uid=user()?.uid||null;if(uid!==identity){identity=uid;clear();message.textContent=uid?'กำลังโหลด...':'กรุณาเข้าสู่ระบบก่อน';if(uid&&visible())void run('getSigners');}}
 window.sgcuAuth?.onAuthStateChanged?.(window.sgcuAuth.auth,authChanged);
 window.addEventListener('sgcu:system-admin-updated',()=>{authChanged();void refreshPermissions();});
 window.sgcuDocumentSigners={refreshPermissions};
 window.addEventListener('sgcu:project-hub-tab',e=>{if(e.detail?.tab==='documents'){if(!loaded)void run('getSigners');else void refreshPermissions();}});
 function requestedYear(){const requested=sessionStorage.getItem('sgcu:document-signer-year');if(!/^2[5-9]\d{2}$/.test(requested||''))return false;sessionStorage.removeItem('sgcu:document-signer-year');if(dirty&&!confirm('เปลี่ยนปีและละทิ้งข้อมูลที่ยังไม่บันทึก?'))return false;clear();year.value=requested;window.sgcuProjectHub?.select('documents');return true;}
 window.addEventListener('sgcu:page-active',e=>{if(e.detail?.page==='project-live-staff'){authChanged();if(!requestedYear())void refreshPermissions();}});
 controls();if(!requestedYear()&&visible()&&user())void run('getSigners');
})();
