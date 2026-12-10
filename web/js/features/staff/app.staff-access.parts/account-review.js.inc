  const openStaffAccountReview = (() => {
 const $=id=>document.getElementById(id);
 let records=[],profileRequest=0;
 const detail=document.createElement('dialog');detail.id='staffAccountReviewDialog';detail.className='staff-account-detail';detail.setAttribute('aria-labelledby','staffAccountReviewDetailTitle');
 const heading=document.createElement('h2');heading.id='staffAccountReviewDetailTitle';heading.className='modal-title';heading.textContent='รายละเอียดผู้ปฏิบัติงาน';
 const content=document.createElement('div');content.className='staff-account-review-content';
 let busy=false;
 const close=document.createElement('button');close.type='button';close.className='staff-account-close';close.textContent='×';close.setAttribute('aria-label','ปิดรายละเอียดคำขอ');close.onclick=()=>{if(!busy)detail.close()};detail.addEventListener('cancel',event=>{if(busy)event.preventDefault()});detail.addEventListener('click',event=>{if(event.target===detail&&!busy){const rect=detail.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)detail.close()}});detail.append(heading,content,close);document.body.append(detail);
 const result=document.createElement('p');result.id='staffAccountReviewResult';result.setAttribute('role','status');result.className='section-text-sm';$('staffApprovalMainPanel').prepend(result);
 const actions=document.createElement('div');actions.className='staff-account-actions';detail.insertBefore(actions,close);
 const yearLabel=document.createElement('label');yearLabel.htmlFor='staffAccountReviewYear';yearLabel.textContent='ปีการศึกษาของคำขอนี้';
 const year=document.createElement('input');year.id='staffAccountReviewYear';year.type='number';year.min='2500';year.max='2599';year.inputMode='numeric';year.className='login-input';
 const reasonLabel=document.createElement('label');reasonLabel.htmlFor='staffAccountReviewReason';reasonLabel.textContent='เหตุผลที่ปฏิเสธ';
 const reason=document.createElement('textarea');reason.id='staffAccountReviewReason';reason.maxLength=500;reason.className='login-input';
 const positionLabel=document.createElement('label');positionLabel.htmlFor='staffAccountReviewPosition';positionLabel.textContent='ตำแหน่งที่จะอนุมัติ';
 const positionInput=document.createElement('input');positionInput.id='staffAccountReviewPosition';positionInput.className='login-input';positionInput.setAttribute('list','staffPositionOptionsList');
 const feedback=document.createElement('p');feedback.id='staffAccountReviewFeedback';feedback.setAttribute('role','status');
 for(const el of [yearLabel,year,reasonLabel,reason,feedback])detail.insertBefore(el,actions);
 const canManage=item=>isSuperStaff() && (Boolean(item.year)||window.sgcuSystemAdminAccess?.isAdmin());
 function actionButton(id,label,fn,primary=false){const button=document.createElement('button');button.id=id;button.type='button';button.textContent=label;button.className=primary?'btn-primary':'btn-ghost';button.onclick=fn;actions.append(button);return button}
 let detailActor='';
 let morePopup=null,moreToggle=null;
 const hideMore=()=>{if(morePopup?.matches(':popover-open'))morePopup.hidePopover()};
 const clearMore=()=>{hideMore();morePopup?.remove();morePopup=null;moreToggle=null};
 detail.addEventListener('close',clearMore);
 window.addEventListener('resize',hideMore);
 content.addEventListener('scroll',hideMore);
 function openStaff(item){
  clearMore();
  const previousList=content.querySelector('.representative-roster-list');const scrollLeft=previousList?.scrollLeft||0,scrollTop=previousList?.scrollTop||0;const restoreFocus=previousList?.contains(document.activeElement);
  detailActor=readCurrentUser()?.uid;const actor=detailActor;heading.textContent=item.pending?'ตรวจคำขอสตาฟ':'รายละเอียดผู้ปฏิบัติงาน';
  detail.querySelector('.staff-account-status-footer')?.remove();
  content.replaceChildren();
  const identity=document.createElement('div');identity.className='staff-account-review-identity';
  const identityText=document.createElement('div'),name=document.createElement('strong'),email=document.createElement('span'),badge=document.createElement('span');
  name.textContent=item.name;email.textContent=item.email;identityText.append(name,email);badge.className='badge representative-status-badge '+(item.pending?'badge-pending':'badge-approved');badge.textContent=item.pending?'รออนุมัติ':'อนุมัติแล้ว';identity.append(identityText);content.append(identity);
  const accountItems=records.filter(r=>!r.removed&&r.accountKey===item.accountKey).sort((a,b)=>Number(b.pending)-Number(a.pending)||String(b.year).localeCompare(String(a.year))||b.at-a.at);
  const workspace=document.createElement('div');workspace.className='staff-account-workspace representative-workspace';
  const roster=document.createElement('aside');roster.className='representative-roster';roster.setAttribute('aria-label','คำขอและตำแหน่งของบัญชีนี้');
  const rosterHeading=document.createElement('div');rosterHeading.className='representative-roster-heading';rosterHeading.textContent='คำขอและตำแหน่ง';const total=document.createElement('span');total.textContent=accountItems.length+' รายการ';rosterHeading.append(total);
  const list=document.createElement('div');list.className='representative-roster-list';
  for(const entry of accountItems){const button=document.createElement('button');button.type='button';button.className='representative-person';button.dataset.assignmentId=entry.id;button.setAttribute('aria-pressed',String(entry.id===item.id));
   const title=document.createElement('span');title.className='representative-person-name';title.textContent=entry.position;
   const meta=document.createElement('span');meta.className='representative-person-role';meta.textContent='ปี '+(entry.year||'ยังไม่ระบุ');
   const status=document.createElement('span');status.className='badge representative-status-badge '+(entry.pending?'badge-pending':'badge-approved');status.textContent=entry.pending?'รออนุมัติ':'อนุมัติแล้ว';const metaRow=document.createElement('span');metaRow.className='staff-account-record-meta';metaRow.append(meta,status);button.append(title,metaRow);button.onclick=()=>openStaff(entry);list.append(button);
  }
  const scope=document.createElement('p');scope.className='representative-missing';scope.textContent='การดำเนินการมีผลเฉพาะรายการที่เลือก';roster.append(rosterHeading,list,scope);
  const pane=document.createElement('section');pane.className='staff-account-selected representative-profile';pane.setAttribute('aria-label','รายละเอียดรายการที่เลือก');
  const selectedHeading=document.createElement('div');selectedHeading.className='representative-profile-header';const selectedText=document.createElement('div'),eyebrow=document.createElement('div'),positionHeading=document.createElement('h3'),yearText=document.createElement('p');
  eyebrow.className='representative-eyebrow';eyebrow.textContent=item.pending?'คำขอที่เลือก':'ตำแหน่งที่เลือก';positionHeading.textContent=item.position;yearText.textContent='ปีการศึกษา '+(item.year||'ยังไม่ระบุ');selectedText.append(eyebrow,positionHeading,yearText);selectedHeading.append(selectedText);pane.append(selectedHeading);
  workspace.append(roster,pane);content.append(workspace);
  const profile=item.profile||{nick:'ยังไม่ระบุ',studentId:'ยังไม่ระบุ',faculty:'ยังไม่ระบุ',studyYear:'ยังไม่ระบุ'};
  for(const [title,fields] of [
   ['ข้อมูลผู้สมัคร',[['ชื่อเล่น',profile.nick],['รหัสนิสิต',formatStudentId(profile.studentId)],['คณะ',profile.faculty],['ชั้นปี',profile.studyYear]]],
   [item.pending?'รายละเอียดคำขอ':'รายละเอียดตำแหน่ง',[['ฝ่าย / หมวดงาน',item.division],['ตำแหน่งที่สมัครเดิม',item.requestedPosition||item.position],['รหัสตำแหน่ง',item.pending?'ยังไม่ออกรหัส':item.code],[item.raw.source==='direct-assignment'?'ผู้ดูแลเพิ่มเมื่อ':'ยื่นคำขอเมื่อ',item.at.getTime() ? new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}).format(item.at) : 'ไม่ระบุ']]]
  ]){
   const section=document.createElement('section');section.className='borrow-detail-section';const titleEl=document.createElement('h3');titleEl.className='borrow-detail-section-title';titleEl.textContent=title;const list=document.createElement('dl');list.className='modal-section-grid';
   for(const [label,value] of fields){const field=document.createElement('div'),term=document.createElement('dt'),description=document.createElement('dd');term.className='modal-item-label';description.className='modal-item-value';term.textContent=label;description.textContent=value;field.append(term,description);list.append(field)}section.append(titleEl,list);if(title==='ข้อมูลผู้สมัคร'){section.classList.add('staff-account-profile');const accountBody=document.createElement('div');accountBody.className='staff-account-summary';accountBody.append(identity,list);section.append(accountBody);content.insertBefore(section,workspace)}else pane.append(section);
  }
  const requestSection=pane.lastElementChild;requestSection.append(yearLabel,year,positionLabel,positionInput,reasonLabel,reason);positionLabel.textContent=item.pending?'ตำแหน่งที่จะอนุมัติ':'ปรับตำแหน่ง';positionInput.value=item.position;positionInput.disabled=!canManage(item);
  detail.dataset.stage='review';
  year.value=item.year;year.disabled=!!item.year||!window.sgcuSystemAdminAccess?.isAdmin();yearLabel.hidden=year.hidden=!!item.year;
  reason.value='';reasonLabel.hidden=reason.hidden=true;feedback.textContent=!canManage(item)?'บัญชีนี้ไม่มีสิทธิ์จัดการรายการนี้':!item.year?'คำขอนี้ยังไม่มีปี กรุณาตรวจสอบและกรอกปีก่อนอนุมัติ':'';actions.replaceChildren();
  const confirmAction=action=>{
   if(actor!==readCurrentUser()?.uid||!canManage(item)||item.removed)return;
   const targetYear=item.year||year.value.trim();
   const targetPosition=positionInput.value.trim();if(['approve','edit'].includes(action)&&!targetPosition){feedback.textContent='กรุณาระบุตำแหน่ง';positionInput.focus();return}
   if(action==='approve'&&!/^25\d{2}$/.test(targetYear)){feedback.textContent='กรุณาระบุปีการศึกษา พ.ศ. 2500–2599';year.focus();return}
   hideMore();
   if(action==='reject'&&!reason.value.trim()){
    reason.hidden=reasonLabel.hidden=false;feedback.textContent='กรุณาระบุเหตุผลที่ปฏิเสธ';
    if(!item.pending&&!$('staffAccountReviewRejectContinue'))actionButton('staffAccountReviewRejectContinue','ตรวจสอบการไม่อนุมัติ',()=>confirmAction('reject'),true);
    reason.focus();return;
   }
   const rejectionReason=reason.value.trim();
   const label=({approve:'อนุมัติคำขอ',reject:'ไม่อนุมัติคำขอ',revoke:'ถอนตำแหน่ง',edit:'บันทึกตำแหน่ง',pending:'คืนเป็นรออนุมัติ',delete:'ลบคำขอ'})[action];
   feedback.textContent=`ยืนยัน${label}ของ ${item.name}${targetYear?' · ปี '+targetYear:''}?`+(action==='revoke'?' ตำแหน่งปีอื่นยังคงอยู่':'');
   if(['approve','edit'].includes(action))feedback.textContent+=' ตำแหน่ง: '+targetPosition;
   if(action==='delete')feedback.textContent+=' รายการนี้จะถูกลบออกจากประวัติคำขอ';
   if(!item.pending&&['pending','reject','delete'].includes(action))feedback.textContent+=' สิทธิ์จากตำแหน่งของคำขอนี้จะถูกยกเลิก โดยตำแหน่งปีอื่นยังคงอยู่';
   detail.dataset.stage='confirm';year.disabled=true;reason.disabled=true;positionInput.disabled=true;actions.replaceChildren();
   actionButton('staffAccountReviewBack','กลับ',()=>openStaff(item));
   actionButton('staffAccountReviewConfirm','ยืนยัน'+label,async()=>{
    if(actor!==readCurrentUser()?.uid||!canManage(item)||item.removed)return;
    if(busy)return;
    busy=true;detail.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=true);feedback.textContent='กำลังบันทึก...';
    try{
     const latest=[...currentPendingApplications,...currentApprovedHistory].find(entry=>String(entry.id)===String(item.id));
     if(!latest||latest.status!==item.raw.status||latest.approvedPositionCode!==item.raw.approvedPositionCode||latest.academicYear!==item.raw.academicYear)throw Error('รายการเปลี่ยนแล้ว กรุณาปิดแล้วเปิดรายละเอียดใหม่');
     const options={position:targetPosition,academicYear:targetYear,reason:rejectionReason,confirmed:true};
     let ok=false;
     if(action==='approve'||(action==='reject'&&item.pending))ok=await updateApplicationStatus(item.id,action,options);
     else if(action==='edit')ok=await updateApprovedPosition(item.id,targetPosition);
     else if(action==='delete')ok=await deleteStaffApplication(item.id,options);
     else ok=await revokeApprovedApplication(item.id,action==='pending'?'pending':'rejected',options);
     if(!ok)throw Error(approvalMessageEl?.textContent||'บันทึกไม่สำเร็จ กรุณาลองใหม่');
     detail.close();result.textContent=`${label}แล้ว: ${item.name} · ปี ${targetYear}`;result.tabIndex=-1;result.focus();
    }catch(error){feedback.textContent=error.message||'บันทึกไม่สำเร็จ';}
    finally{busy=false;close.disabled=false;actions.querySelectorAll('button').forEach(el=>el.disabled=false);}
   },true);
  };

  reason.disabled=false;
  positionInput.oninput=null;
  let saveButton=null;
  if(canManage(item)){
   if(item.pending){
    actionButton('staffAccountReviewDelete','ลบคำขอ',()=>confirmAction('delete'));
    actionButton('staffAccountReviewReject','ปฏิเสธ',()=>{reasonLabel.hidden=reason.hidden=false;confirmAction('reject')});
    actionButton('staffAccountReviewApprove','อนุมัติ',()=>confirmAction('approve'),true);
   }else{
    const toggle=actionButton('staffAccountReviewMore','',()=>{});
    toggle.classList.add('staff-account-more-toggle');toggle.innerHTML='<span aria-hidden="true">⋯</span>';
    toggle.setAttribute('aria-label','เพิ่มเติม');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','staffAccountReviewMoreOptions');
    const options=document.createElement('div');options.className='staff-account-more-options';options.id='staffAccountReviewMoreOptions';options.setAttribute('popover','auto');options.setAttribute('role','group');options.setAttribute('aria-label','จัดการตำแหน่งเพิ่มเติม');
    // A native invoker stays associated with the auto-dismiss popover, so a
    // second click closes it instead of dismissing and immediately reopening it.
    toggle.setAttribute('popovertarget',options.id);toggle.setAttribute('popovertargetaction','toggle');
    options.addEventListener('toggle',()=>{
     const open=options.matches(':popover-open');toggle.setAttribute('aria-expanded',String(open));
     if(!open)return;
     const rect=toggle.getBoundingClientRect(),box=options.getBoundingClientRect();
     options.style.left=Math.max(12,Math.min(rect.right-box.width,window.innerWidth-box.width-12))+'px';
     options.style.top=Math.max(12,rect.top-box.height-8>=12?rect.top-box.height-8:Math.min(rect.bottom+8,window.innerHeight-box.height-12))+'px';
     options.querySelector('button')?.focus({preventScroll:true});
    });
    options.addEventListener('keydown',event=>{
     if(event.key==='Escape'){event.preventDefault();event.stopPropagation();options.hidePopover();toggle.focus()}
    });
    detail.append(options);morePopup=options;moreToggle=toggle;
    const option=(id,label,action,danger=false)=>{
     const button=actionButton(id,label,()=>confirmAction(action));
     if(danger)button.classList.add('staff-account-danger');
     options.append(button);
    };
    option('staffAccountReviewPending','คืนเป็นรออนุมัติ','pending');
    option('staffAccountReviewReject','เปลี่ยนเป็นไม่อนุมัติ','reject');
    option('staffAccountReviewRevoke','ถอนตำแหน่งปี '+item.year,'revoke',true);
    option('staffAccountReviewDelete','ลบคำขอ','delete',true);
    saveButton=actionButton('staffAccountReviewSave','บันทึกการเปลี่ยนแปลง',()=>confirmAction('edit'),true);
    saveButton.hidden=true;
    positionInput.oninput=()=>{saveButton.hidden=positionInput.value.trim()===item.position.trim()};
   }
  }
  if(isSuperStaff() && typeof openDirectStaffAssignment === 'function'){
   const add=actionButton('staffAccountAddPosition',item.pending?'เพิ่มตำแหน่งสตาฟ':'เพิ่มตำแหน่ง',()=>{detail.close();openDirectStaffAssignment(item.email)});
   if(saveButton)actions.insertBefore(add,moreToggle||saveButton);
  }
  pane.append(feedback,actions);
  if(!detail.open)detail.showModal();
  if(restoreFocus)list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});list.scrollLeft=scrollLeft;list.scrollTop=scrollTop;
 }

 detail.addEventListener('cancel',event=>{
  if(morePopup?.matches(':popover-open')&&!busy){event.preventDefault();hideMore();moreToggle?.focus()}
 });
 window.addEventListener('sgcu:auth-state',()=>{profileRequest++;if(detail.open)detail.close()});
 const mapRecord=raw=>{
  const encoded=/^SGCU(\d{2})\./.exec(raw.approvedPositionCode||'');
  const created=raw.createdAt?.toDate?.()||new Date(raw.createdAt||0);
  return {raw,id:String(raw.id),accountKey:raw.applicantUid||String(raw.applicantEmail||'').toLowerCase(),name:raw.applicantName||raw.applicantEmail||'ไม่ระบุชื่อ',email:raw.applicantEmail||'',
   pending:raw.status==='pending',position:raw.approvedPosition||raw.requestedPosition||'ไม่ระบุตำแหน่ง',requestedPosition:raw.requestedPosition||'',
   division:divisionCodeLabel(getStaffApprovalPositionDivision(raw.approvedPosition||raw.requestedPosition||'',raw.approvedPositionCode||'')),year:raw.academicYear||(encoded?'25'+encoded[1]:''),code:raw.approvedPositionCode||'—',at:Number.isNaN(created.getTime())?new Date(0):created};
 };
 return source=>{
  if(busy)return;
  const targetId=String(source.primaryApplicationId||source.id||'');
  records=[...currentPendingApplications,...currentApprovedHistory].map(mapRecord);
  const target=records.find(item=>item.id===targetId);if(!target)return;
  const fill=profile=>{
   const academic=deriveAcademicProfile(profile||{},target.email,target.raw.createdAt||target.raw.updatedAt);
   for(const record of records.filter(r=>r.accountKey===target.accountKey))record.profile={nick:profile?.nickname||target.raw.applicantNick||'ยังไม่ระบุ',studentId:getMeaningfulProfileValue(profile?.studentId,academic.studentId,'ยังไม่ระบุ'),faculty:getMeaningfulProfileValue(profile?.faculty,academic.faculty,'ยังไม่ระบุ'),studyYear:getMeaningfulProfileValue(academic.year,profile?.year,'ยังไม่ระบุ')};
  };
  fill(readLoginProfiles()[normalizeAccountEmail(target.email)]||{});openStaff(target);
  const request=++profileRequest,uid=target.raw.applicantUid;
  if(uid&&firestore?.getDoc)firestore.getDoc(firestore.doc(firestore.db,COLLECTION_USER_PROFILES,uid)).then(snap=>{
   if(request!==profileRequest||!detail.open||!snap.exists())return;fill(snap.data());
   // Only refresh account fields; do not reset selection or in-progress edits.
   const profile=target.profile,values=[profile.nick,formatStudentId(profile.studentId),profile.faculty,profile.studyYear];
   content.querySelectorAll('.staff-account-profile dd').forEach((el,index)=>el.textContent=values[index]);
  }).catch(()=>{});
 };
})();
