/* Basic retention controls; visual design can be refined independently. */
(function () {
  const user = () => window.sgcuAuth?.auth?.currentUser;
  let generation=0, historyCursor=null, noticeCursor=null, previewCursor=null, busy=false, identity=null;
  const ms = value => typeof value==='number'?value:typeof value?._seconds==='number'?value._seconds*1000:typeof value?.seconds==='number'?value.seconds*1000:Date.parse(value);
  const date = value => Number.isFinite(ms(value))?new Date(ms(value)).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'}):'—';
  const reasons={'orphan-staff-history':'ประวัติสตาฟที่ถอนไปแล้วครบระยะเก็บ','retention-15-months':'ครบระยะเก็บ 1 ปี 3 เดือน','retention-24-months':'ครบระยะเก็บ 2 ปี','staff-two-years':'อายุข้อมูลสตาฟ 2 ปี','treasurer':'เก็บประวัติเหรัญญิก','review-hold':'อยู่ระหว่างตรวจสอบ','unfinished':'รายการยังไม่สิ้นสุด','closure-required':'ยังไม่ได้บันทึกปิดเรื่อง','closure-date-required':'ต้องตรวจวันปิดเรื่อง','active-application':'คำขอหรือสิทธิ์ยังใช้งาน','missing-release-date':'ยังไม่ได้กำหนดวันเริ่มนับข้อมูลเก่า','processing-failed':'ดำเนินการไม่สำเร็จ','visitor-details-15-months':'ตัวระบุผู้เข้าชมครบ 1 ปี 3 เดือน'};
  const reason=value=>reasons[value]||'ต้องตรวจสอบข้อมูลที่เกี่ยวข้อง';
  const collectionName=value=>document.querySelector(`#retentionCollection option[value="${value.replace(/[^a-zA-Z_]/g,'')}"]`)?.textContent||value;
  const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
  async function call(action,params={}) {
    const current=user();if(!current)throw Error('กรุณาเข้าสู่ระบบ');
    const token=await current.getIdToken();
    if(user()?.uid!==current.uid)throw Error('บัญชีเปลี่ยนแล้ว');
    const projectId=current.auth?.app?.options?.projectId||window.sgcuAuth.auth.app.options.projectId;
    const endpoint=window.sgcuMeetingEmulator?'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/retention':`https://asia-southeast1-${projectId}.cloudfunctions.net/retention`;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    try {
      const response=await (globalThis.sgcuMigrationFetch || fetch)(endpoint,{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...params})});
      const data=await response.json();if(user()?.uid!==current.uid)throw Error('บัญชีเปลี่ยนแล้ว');
      if(!response.ok)throw Error(data.error||'ดำเนินการไม่สำเร็จ');return data;
    } finally {clearTimeout(timer);}
  }
  async function notices(append=false) {
    const panel=document.getElementById('retentionNotices'),list=document.getElementById('retentionNoticeList'),status=document.getElementById('retentionNoticeStatus');
    if(!panel||!user())return;
    const current=++generation;panel.hidden=false;status.textContent='กำลังตรวจวันหมดอายุสิทธิ์สตาฟ…';
    try {
      const data=await call('notices',append&&noticeCursor?{cursor:noticeCursor}:{});if(current!==generation)return;
      if(!append)list.replaceChildren();panel.hidden=!data.items.length&&!list.children.length;status.textContent='';noticeCursor=data.cursor;document.getElementById('retentionNoticeMore').hidden=!noticeCursor;
      for(const item of data.items){
        const row=node('li','');
        row.append(node('p',`${item.email} · ${item.positionCode} · ปี ${item.academicYear}`),node('p',`หมดอายุ ${date(item.expiresAt)} · ลบข้อมูลสตาฟ ${date(item.deleteAt)}${item.stage==='final'?' · ใกล้ถึงวันลบข้อมูล':''}`));
        if(item.requestedAt)row.append(node('p','ส่งคำขอต่ออายุแล้ว'));
        if(item.email===user()?.email?.toLowerCase()&&!item.requestedAt){const button=node('button','ขอต่ออายุ');button.type='button';button.className='btn-ghost';button.onclick=()=>act(button,'requestRenewal',{noticeId:item.id},status);row.append(button);}
        if(item.canApprove){const button=node('button','อนุมัติต่ออายุ 1 ปี');button.type='button';button.className='btn-primary';button.onclick=()=>act(button,'renew',{noticeId:item.id,expectedExpiresAt:ms(item.expiresAt)},status);row.append(button);}
        list.append(row);
      }
    }catch(error){if(current===generation)status.textContent=error.message;}
  }
  async function act(button,action,params,status){
    if(busy)return;busy=true;button.disabled=true;const identity=user()?.uid;
    try{await call(action,params);if(user()?.uid===identity){status.textContent='บันทึกแล้ว';await notices();}}
    catch(error){if(user()?.uid===identity)status.textContent=error.message;}
    finally{busy=false;button.disabled=false;}
  }
  async function history(append=false){
    const status=document.getElementById('retentionAdminStatus'),list=document.getElementById('retentionHistory');
    try{
      const data=await call('history',append&&historyCursor?{cursor:historyCursor}:{});
      if(!append)list.replaceChildren();
      for(const item of data.items)list.append(node('li',`${date(item.at)} · ${collectionName(item.collection)} · ${item.recordId.slice(0,16)} · ${item.result==='deleted'?'ลบสำเร็จ':'ล้มเหลว'} · ${reason(item.reason)}`));
      historyCursor=data.cursor;document.getElementById('retentionHistoryMore').hidden=!historyCursor;
      if(!data.items.length&&!append)list.append(node('li','ยังไม่มีบันทึกการลบ'));
    }catch(error){status.textContent=error.message;}
  }
  async function admin(){
    const panel=document.getElementById('retentionAdmin');if(!panel)return;
    panel.hidden=window.sgcuSystemAdminAccess?.isAdmin()!==true;if(panel.hidden)return;
    const status=document.getElementById('retentionAdminStatus');
    try {
      const result=await call('status');
      status.textContent=result.config?`โหมด: ${{preview:'ตรวจสอบอย่างเดียว',enabled:'ลบอัตโนมัติ',paused:'หยุดไว้'}[result.config.mode]} · วันเริ่มนับข้อมูลเก่า: ${date(result.config.legacyStartedAt)}${result.lastRun?` · รอบล่าสุด ${date(result.lastRun.at)}: เข้าเกณฑ์ ${result.lastRun.candidates || 0} รายการ / ลบ ${result.lastRun.deleted} รายการ / ล้มเหลว ${result.lastRun.failed} รายการ${result.lastRun.incomplete?" · ยังตรวจไม่ครบ จะทำต่อรอบถัดไป":""}`:''}`:'ยังไม่ได้บันทึกวันที่ระบบขึ้น main จึงยังไม่มีการลบอัตโนมัติ';
      for(const button of panel.querySelectorAll('[data-retention-mode]'))button.disabled=!result.config;
      await history();
    }catch(error){status.textContent=error.message;}
  }
  document.querySelectorAll('[data-retention-mode]').forEach(button=>button.addEventListener('click',async()=>{
    if(button.dataset.retentionMode==='enabled'&&!window.confirm('เปิดลบตามนโยบายอัตโนมัติ แม้ไม่มีผู้เปิดดูรายงาน? ข้อมูลที่ลบแล้วกู้จากประวัติการลบไม่ได้'))return;
    await act(button,'mode',{mode:button.dataset.retentionMode},document.getElementById('retentionAdminStatus'));await admin();
  }));
  document.getElementById('retentionHistoryMore')?.addEventListener('click',()=>history(true));
  document.getElementById('retentionAdminRefresh')?.addEventListener('click',admin);
  document.getElementById('retentionNoticeRefresh')?.addEventListener('click',()=>notices());
  document.getElementById('retentionNoticeMore')?.addEventListener('click',()=>notices(true));
  document.getElementById('retentionHoldForm')?.addEventListener('submit',async event=>{
    event.preventDefault();await act(event.submitter,'hold',{path:document.getElementById('retentionCollection').value+'/'+document.getElementById('retentionHoldPath').value.trim(),hold:document.getElementById('retentionHoldValue').checked},document.getElementById('retentionAdminStatus'));
  });
  async function preview(append=false){
    const status=document.getElementById('retentionPreviewStatus'),list=document.getElementById('retentionPreviewList');
    const collection=document.getElementById('retentionCollection').value;
    const labels={keep:'ยังไม่ครบกำหนด',delete:'เข้าเกณฑ์ลบ',hold:'พักการลบ',exempt:'ยกเว้น',warning:'ใกล้หมดอายุ',suspended:'ระงับสิทธิ์'};
    try{
      const result=await call('preview',{collection,...(append&&previewCursor?{cursor:previewCursor}:{})});
      if(document.getElementById('retentionCollection').value!==collection)return;
      if(!append)list.replaceChildren();
      for(const item of result.items)list.append(node('li',`${item.id}${item.positionCode?' · '+item.positionCode:''} · ${labels[item.state]||item.state} · กำหนดลบ ${date(item.deleteAt)} · ${reason(item.reason)}`));
      previewCursor=result.cursor;document.getElementById('retentionPreviewMore').hidden=!previewCursor;status.textContent=result.note;
    }catch(error){status.textContent=error.message;}
  }
  document.getElementById('retentionCollection')?.addEventListener('change',()=>{previewCursor=null;document.getElementById('retentionPreviewList').replaceChildren();document.getElementById('retentionPreviewMore').hidden=true;});
  document.getElementById('retentionPreview')?.addEventListener('click',()=>preview());
  document.getElementById('retentionPreviewMore')?.addEventListener('click',()=>preview(true));
  document.getElementById('retentionBudgetCloseForm')?.addEventListener('submit',async event=>{
    event.preventDefault();if(!window.confirm('ยืนยันว่าคำของบประมาณนี้ดำเนินการเสร็จแล้ว? ระบบจะเริ่มนับระยะเก็บข้อมูล 2 ปีจากวันนี้'))return;
    await act(event.submitter,'closeBudget',{id:document.getElementById('retentionBudgetId').value.trim()},document.getElementById('retentionAdminStatus'));
  });
  window.addEventListener('sgcu:page-active',event=>{if(event.detail?.page==='account-work')void notices();if(event.detail?.page==='system-admin-staff')void admin();});
  window.addEventListener('sgcu:staff-auth-updated',()=>{resetIdentity();if(document.querySelector('.page-view[data-page="account-work"].active'))void notices();});
  function resetIdentity(){
    const next=user()?.uid||null;if(next===identity)return;identity=next;generation++;historyCursor=noticeCursor=previewCursor=null;
    for(const id of ['retentionNoticeList','retentionHistory','retentionPreviewList'])document.getElementById(id)?.replaceChildren();
    for(const id of ['retentionNotices','retentionAdmin']){const p=document.getElementById(id);if(p)p.hidden=true;}
  }
  window.addEventListener('sgcu:auth-state',resetIdentity);
  window.addEventListener('sgcu:staff-auth-updated',resetIdentity);
  window.addEventListener('sgcu:system-admin-updated',()=>{if(document.querySelector('.page-view[data-page="system-admin-staff"].active'))void admin();});
  identity=user()?.uid||null;

})();
