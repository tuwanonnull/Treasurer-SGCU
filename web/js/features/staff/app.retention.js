/* Retention links in work, owner details in account, and staff/admin controls. */
(function () {
  const user = () => window.sgcuAuth?.auth?.currentUser;
  let generation=0, routeGeneration=0, historyCursor=null, noticeCursor=null, previewCursor=null, busy=false, identity=null;
  const ms = value => typeof value==='number'?value:typeof value?._seconds==='number'?value._seconds*1000+(value._nanoseconds||0)/1e6:typeof value?.seconds==='number'?value.seconds*1000+(value.nanoseconds||0)/1e6:Date.parse(value);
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
  let noticeItems=new Map(), noticeShown=3, noticeWorking=false, noticeContext='work', focusNotice=false, selectedNoticeId=null, autoTimer=null, noticeReads=0;
  const badgeTone=item=>item.requestedAt?'reviewing':['final','suspended'].includes(item.stage)?'rejected':'pending';
  const shortDate=value=>Number.isFinite(ms(value))?new Date(ms(value)).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}):'ยังไม่ระบุ';
  const styled=(tag,text,className)=>{const el=node(tag,text);el.className=className;return el;};
  function noticeMessage(text,tone='info'){
    const status=document.getElementById('retentionNoticeStatus');
    status.textContent=text;status.dataset.tone=tone;status.hidden=!text||(tone==='success'&&noticeContext==='own'&&!!noticeItems.get(selectedNoticeId)?.requestedAt);
  }
  const visibleNoticeItems=()=>[...noticeItems.values()].filter(item=>(!selectedNoticeId||item.id===selectedNoticeId)&&(noticeContext==='own'?item.email===user()?.email?.toLowerCase():noticeContext==='review'&&item.canApprove));
  function publishWorkNotices(){
    const email=user()?.email?.toLowerCase(), rows=[];
    for(const item of noticeItems.values()){
      for(const mode of ['normal','staff']){
        if(mode==='normal'?item.email!==email:(!item.canApprove||!item.requestedAt))continue;
        const own=mode==='normal',expired=['final','suspended'].includes(item.stage);
        rows.push({id:`retention-${mode}-${item.id}`,retentionNoticeId:item.id,service:'staff',mode,
          title:`ต่ออายุสิทธิ์สตาฟปี ${item.academicYear}`,org:own?'สิทธิ์สตาฟของคุณ':item.email,
          purpose:item.positionCode, badgeTone:badgeTone(item), bucket:own&&item.requestedAt?'waiting':'action',
          status:item.requestedAt?(own?'รออนุมัติต่ออายุ':'รอคุณอนุมัติ'):expired?'สิทธิ์หมดอายุ':'ใกล้หมดอายุ',
          next:own?(item.requestedAt?`รอเหรัญญิกปี ${item.academicYear} หรือแอดมินอนุมัติ`:'ขอต่ออายุสิทธิ์สตาฟ'):item.email,
          deadline:`กำหนดลบ ${shortDate(item.deleteAt)}`,due:Number.isFinite(ms(item.deleteAt))?Math.ceil((ms(item.deleteAt)-Date.now())/86400000):null});
      }
    }
    window.sgcuRetentionWork.rows=rows;
    window.dispatchEvent(new CustomEvent('sgcu:retention-work-updated'));
  }
  function publishReviewNotices(){
    window.sgcuRetentionReview.rows=[...noticeItems.values()].filter(item=>item.canApprove&&item.requestedAt);
    window.dispatchEvent(new CustomEvent('sgcu:retention-review-updated'));
  }
  function openWorkNotice(id,mode){
    const item=noticeItems.get(id),dialog=document.getElementById('retentionWorkDialog');
    if(!item||!dialog||!['account-work','staff-approval'].includes(activeNoticePage())||(activeNoticePage()==='staff-approval'&&(!item.requestedAt||mode!=='staff'))||(mode==='staff'?!item.canApprove:item.email!==user()?.email?.toLowerCase()))return;
    document.getElementById('retentionDialogTitle').textContent=`ต่ออายุสิทธิ์สตาฟปี ${item.academicYear}`;
    generation++;routeGeneration++;noticeContext=mode==='staff'?'review':'own';selectedNoticeId=id;
    document.getElementById('retentionDialogSlot').append(document.getElementById('retentionNotices'));
    renderNotices();noticeMessage('');document.getElementById('retentionNotices').hidden=false;
    document.getElementById('retentionNoticeRefresh').hidden=true;
    dialog.showModal();document.body.classList.add('work-detail-open');scheduleAutoRefresh();
  }
  window.sgcuRetentionWork={rows:[],open:openWorkNotice};
  window.sgcuRetentionReview={rows:[],open:id=>openWorkNotice(id,'staff'),async renew(id,expectedExpiresAt){
    const item=noticeItems.get(id);
    if(noticeWorking)throw Error('กำลังดำเนินการ กรุณารอสักครู่');
    if(!item?.canApprove||!item.requestedAt)throw Error('รายการเปลี่ยนแล้ว กรุณาปิดแล้วเปิดรายละเอียดใหม่');
    noticeWorking=true;generation++;
    try{return await call('renew',{noticeId:id,expectedExpiresAt});}
    finally{noticeWorking=false;await notices();}
  }};
  const workDialog=document.getElementById('retentionWorkDialog');
  document.getElementById('retentionDialogClose')?.addEventListener('click',()=>workDialog.close());
  workDialog?.addEventListener('close',()=>{
    if(workDialog.open)return;
    clearTimeout(autoTimer);document.getElementById('retentionNoticeRefresh').hidden=false;
    const heading=document.querySelector('#retentionNotices .retention-heading');
    heading.append(document.getElementById('retentionNoticeRefresh'));
    heading.after(document.getElementById('retentionNoticeStatus'));
    document.getElementById('retentionDialogFooter').replaceChildren();
    const reviewId=selectedNoticeId;
    const returnId=`retention-${noticeContext==='own'?'normal':'staff'}-${selectedNoticeId}`;
    const wasLoading=document.getElementById('retentionNotices').getAttribute('aria-busy')==='true';
    document.body.classList.remove('work-detail-open');selectedNoticeId=null;
    if(['account-work','staff-approval'].includes(activeNoticePage())){
      generation++;routeGeneration++;noticeContext='work';document.getElementById('retentionNotices').hidden=true;
      document.getElementById('retentionDialogSlot')?.append(document.getElementById('retentionNotices'));
      if(wasLoading&&!noticeWorking)void notices();
      const target=activeNoticePage()==='staff-approval'?([...document.querySelectorAll('[data-renewal-id]')].find(el=>el.dataset.renewalId===reviewId)||document.getElementById('staffApprovalPanelTitle')):([...document.querySelectorAll('#request-list [data-detail]')].find(el=>el.dataset.detail===returnId)||document.getElementById('list-title'));
      if(target){if(target.tagName!=='BUTTON')target.tabIndex=-1;target.focus({preventScroll:true});}
    }
  });
  workDialog?.addEventListener('click',event=>{
    if(event.target!==workDialog)return;
    const box=workDialog.getBoundingClientRect();
    if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)workDialog.close();
  });
  async function allWorkNotices(scope){
    const items=[];let cursor;
    do{const data=await call('notices',{scope,...(cursor?{cursor}:{})});items.push(...data.items);cursor=data.cursor;}while(cursor);
    return items;
  }
  function renderNotices(){
    if(!selectedNoticeId)return;
    const list=document.getElementById('retentionNoticeList');
    const items=visibleNoticeItems().sort((a,b)=>Number(!!b.requestedAt)-Number(!!a.requestedAt)||(ms(a.deleteAt)||Infinity)-(ms(b.deleteAt)||Infinity));
    document.getElementById('retentionNoticeTitle').textContent=noticeContext==='own'?'สิทธิ์สตาฟของฉัน':'ต่ออายุสิทธิ์สตาฟ';
    document.getElementById('retentionNoticeSummary').textContent=noticeContext==='own'?'วันหมดอายุและสถานะคำขอต่ออายุของคุณ':`รายการที่คุณมีสิทธิ์พิจารณา ${items.length}${noticeCursor?' ขึ้นไป':''} รายการ · แสดงคำขอที่ส่งแล้วก่อน`;
    document.getElementById('retentionNoticeHelp').textContent=noticeContext==='own'?'ต่ออายุครั้งละ 1 ปี นับจากวันหมดอายุเดิม เมื่อสิทธิ์สตาฟหมดอายุ บัญชีทั่วไปยังใช้ยืมของและจองห้องได้ตามสิทธิ์เดิม':'อนุมัติได้เฉพาะปีที่คุณเป็นเหรัญญิก หรือทุกปีสำหรับแอดมินระบบ';
    document.getElementById('retentionNoticeHelp').hidden=noticeContext==='own'&&items.some(item=>item.requestedAt);
    const modal=!!selectedNoticeId,footer=document.getElementById('retentionDialogFooter');
    if(modal)footer.replaceChildren(document.getElementById('retentionNoticeStatus'));
    list.replaceChildren();
    for(const item of items.slice(0,noticeShown)){
      const owner=noticeContext==='own',urgent=item.stage==='final'||item.stage==='suspended';
      const row=styled('li','','retention-item'),main=styled('div','','retention-item-main'),meta=styled('div','','retention-item-meta');
      row.dataset.noticeId=item.id;
      meta.append(styled('span',owner?'สิทธิ์ของคุณ':'ให้คุณพิจารณา','retention-category'));
      const label=item.requestedAt?'รออนุมัติต่ออายุ':item.stage==='final'?'ใกล้ถึงวันลบข้อมูลสตาฟ':item.stage==='suspended'?'สิทธิ์สตาฟหมดอายุ':'ใกล้หมดอายุ';
      const badge=styled('span',label,`badge badge-${badgeTone(item)} retention-badge`);meta.append(badge);
      main.append(meta,styled('h3',owner?`สตาฟปี ${item.academicYear}`:item.email,'retention-item-title'));
      if(!owner)main.append(styled('p',`ตำแหน่งสตาฟปี ${item.academicYear}`,'retention-item-year'));
      const instruction=item.requestedAt?(owner?`ส่งคำขอแล้ว รอเหรัญญิกปี ${item.academicYear} หรือแอดมินอนุมัติ`:'เจ้าของตำแหน่งส่งคำขอต่ออายุแล้ว'):owner?`ขอต่ออายุเพื่อให้เหรัญญิกปี ${item.academicYear} หรือแอดมินพิจารณา`:'ตรวจสอบตำแหน่งก่อนอนุมัติต่ออายุ';
      main.append(styled('p',instruction,'retention-instruction'));
      if(item.requestedAt&&urgent)main.append(styled('p','สิทธิ์ยังระงับอยู่จนกว่าจะได้รับอนุมัติ','retention-expired-note'));
      const dates=styled('dl','','retention-dates');
      for(const [label,value] of [['สิทธิ์หมดอายุ',item.expiresAt],['กำหนดลบข้อมูลสตาฟ',item.deleteAt]]){const field=node('div','');field.append(node('dt',label),node('dd',shortDate(value)));dates.append(field);}
      main.append(dates);
      const detail=styled('div','','retention-details');detail.append(node('p',`รหัสตำแหน่ง ${item.positionCode}`));
      if(owner)detail.append(node('p',item.email));
      if(!owner)detail.append(node('p','ต่ออายุครั้งละ 1 ปี นับจากวันหมดอายุเดิม'));main.append(detail);
      const actions=styled('div','','retention-item-actions');
      if(owner&&!item.requestedAt){const button=styled('button','ขอต่ออายุ','btn-primary');button.type='button';button.onclick=()=>noticeAction(button,'requestRenewal',item);actions.append(button);}
      if(noticeContext==='review'&&item.canApprove&&activeNoticePage()==='account-work'){
        const button=styled('button','ตรวจคำขอต่ออายุ','btn-primary');button.type='button';
        button.onclick=async()=>{
          const actor=user()?.uid;button.disabled=true;
          try{
            await window.sgcuTourNavigation.navigate('staff-approval');
            const deadline=Date.now()+12000;
            while(Date.now()<deadline){
              if(user()?.uid!==actor||activeNoticePage()!=='staff-approval')return;
              if(window.sgcuWorkOpeners?.['staff-approval']?.(item.id)===true)return;
              await new Promise(resolve=>setTimeout(resolve,150));
            }
            const status=document.getElementById('staffAccountReviewResult')||document.getElementById('staffApprovalMessage');
            if(status){status.textContent='ยังเปิดคำขอไม่ได้ รายการอาจเปลี่ยนแปลง กรุณาตรวจสอบรายการรออนุมัติ';status.tabIndex=-1;status.focus();}
          }catch{noticeMessage('ยังเปิดหน้าไม่ได้ กรุณาลองอีกครั้ง','error');}
          finally{button.disabled=false;}
        };actions.append(button);
      }else if(noticeContext==='review'&&item.canApprove){
        const button=styled('button','อนุมัติต่ออายุ 1 ปี',owner?'btn-ghost':'btn-primary');button.type='button';button.setAttribute('aria-expanded','false');
        const confirm=styled('div','','retention-confirm');confirm.hidden=true;
        confirm.append(node('p',`ยืนยันต่ออายุสตาฟปี ${item.academicYear} ให้ ${item.email} อีก 1 ปีจากวันหมดอายุเดิม?`));
        const accept=styled('button','ยืนยันต่ออายุ','btn-primary'),cancel=styled('button','กลับ','btn-ghost');accept.type=cancel.type='button';
        accept.onclick=()=>noticeAction(accept,'renew',item);
        cancel.onclick=()=>{confirm.hidden=true;button.hidden=false;button.setAttribute('aria-expanded','false');button.focus();};
        button.onclick=()=>{confirm.hidden=false;button.hidden=true;button.setAttribute('aria-expanded','true');accept.focus();};
        confirm.append(accept,cancel);actions.append(button,confirm);
      }
      if(modal){
        const statusLine=styled('div','','detail-status-line'),statusValue=node('div','');statusValue.append(badge);statusLine.append(node('span','สถานะปัจจุบัน'),statusValue);
        const facts=styled('dl','','detail-facts');
        for(const [label,value] of [['บัญชี',item.email],['รหัสตำแหน่ง',item.positionCode],['สิทธิ์หมดอายุ',shortDate(item.expiresAt)],['กำหนดลบข้อมูลสตาฟ',shortDate(item.deleteAt)]]){const field=node('div','');field.append(node('dt',label),node('dd',value));facts.append(field);}
        const next=styled('section','','next-step modal-section');next.append(node('h3',item.requestedAt?'ขั้นตอนปัจจุบัน':'สิ่งที่ต้องทำต่อ'),node('p',instruction));
        if(item.requestedAt&&urgent)next.append(styled('p','สิทธิ์ยังระงับอยู่จนกว่าจะได้รับอนุมัติ','retention-expired-note'));
        main.replaceChildren(statusLine,facts,next);
        if(!owner)main.append(styled('p','ต่ออายุครั้งละ 1 ปี นับจากวันหมดอายุเดิม','retention-details'));
        row.append(main);footer.append(actions);
      }else row.append(main,actions);
      list.append(row);
    }
    const more=document.getElementById('retentionNoticeMore');more.hidden=!!selectedNoticeId||(items.length<=noticeShown&&!noticeCursor);
    more.textContent=items.length>noticeShown?`ดูเพิ่ม ${Math.min(3,items.length-noticeShown)} รายการ`:'โหลดรายการเพิ่มเติม';
  }
  function scheduleAutoRefresh(){
    clearTimeout(autoTimer);
    if(workDialog?.open&&user())autoTimer=setTimeout(async()=>{await autoRefresh();scheduleAutoRefresh();},15000);
  }
  async function autoRefresh(){
    if(!workDialog?.open||!user()||document.hidden||noticeWorking||noticeReads||!noticeItems.has(selectedNoticeId)||document.querySelector('#retentionDialogFooter .retention-confirm:not([hidden])'))return;
    await notices(false,'',true);
  }
  window.addEventListener('focus',()=>void autoRefresh());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void autoRefresh();});
  async function notices(append=false,feedback='',quiet=false) {
    const panel=document.getElementById('retentionNotices'),loading=document.getElementById('retentionNoticeLoading');
    if(!panel||!user()||(noticeWorking&&!feedback))return;
    const current=++generation,context=noticeContext,refresh=document.getElementById('retentionNoticeRefresh');
    noticeReads++;
    refresh.disabled=true;panel.setAttribute('aria-busy','true');
    const timer=setTimeout(()=>{if(current===generation&&selectedNoticeId&&!noticeItems.size){panel.hidden=false;loading.hidden=false;noticeMessage('กำลังโหลดข้อมูลการต่ออายุ…');}},250);
    try {
      const data=activeNoticePage()==='account-work'?await Promise.all([allWorkNotices('own'),allWorkNotices('review')]).then(results=>({items:results.flat(),cursor:null})):await allWorkNotices('review').then(items=>({items,cursor:null}));if(current!==generation)return;
      const before=JSON.stringify([...noticeItems.values()].sort((a,b)=>a.id.localeCompare(b.id)));
      const after=JSON.stringify([...new Map(data.items.map(item=>[item.id,item])).values()].sort((a,b)=>a.id.localeCompare(b.id)));
      if(quiet&&before===after){if(document.getElementById('retentionNoticeStatus').dataset.tone==='error')noticeMessage('');return;}
      if(selectedNoticeId&&!data.items.some(item=>item.id===selectedNoticeId)&&!feedback)feedback='รายการนี้ไม่อยู่ในรายการรอต่ออายุแล้ว';
      if(!append){noticeItems.clear();noticeShown=3;}else noticeShown+=3;
      for(const item of data.items)noticeItems.set(item.id,item);
      noticeCursor=data.cursor;if(activeNoticePage()==='account-work')publishWorkNotices();publishReviewNotices();renderNotices();panel.hidden=!selectedNoticeId||(!visibleNoticeItems().length&&!feedback&&!noticeCursor);
      if(context!=='work'&&!visibleNoticeItems().length&&!feedback&&noticeCursor)feedback='มีรายการเพิ่มเติม กดโหลดรายการเพิ่มเติมเพื่อตรวจสอบ';noticeMessage(feedback,feedback?'success':'info');
      if(feedback&&!quiet&&context!=='work')document.getElementById('retentionNoticeStatus').focus({preventScroll:true});
    }catch(error){if(current===generation&&context!=='work'){panel.hidden=false;noticeMessage(quiet||selectedNoticeId?`${feedback?feedback+' · ':''}ยังอัปเดตสถานะไม่ได้ ระบบจะลองใหม่อัตโนมัติ`:feedback?`${feedback} แต่ยังโหลดรายการล่าสุดไม่ได้ กดรีเฟรชเพื่อตรวจสอบ`:'ยังโหลดข้อมูลการต่ออายุไม่ได้ กดรีเฟรชเพื่อลองใหม่ งานและคำขออื่นยังใช้งานได้ตามปกติ',feedback?'info':'error');}}
    finally{noticeReads--;clearTimeout(timer);if(current===generation){loading.hidden=true;refresh.disabled=false;panel.setAttribute('aria-busy','false');if(focusNotice&&!panel.hidden){focusNotice=false;const title=document.getElementById('retentionNoticeTitle');title.tabIndex=-1;title.focus({preventScroll:true});panel.scrollIntoView({block:'start',behavior:'instant'});}}}
  }
  async function noticeAction(button,action,item){
    if(noticeWorking)return;noticeWorking=true;generation++;
    const currentIdentity=user()?.uid,currentGeneration=generation,currentRoute=routeGeneration,panel=document.getElementById('retentionNotices'),label=button.textContent;
    const controls=[...panel.querySelectorAll('button'),...document.querySelectorAll('#retentionDialogFooter button')];
    controls.forEach(el=>el.disabled=true);button.textContent=action==='renew'?'กำลังต่ออายุ…':'กำลังส่งคำขอ…';noticeMessage('');
    try{
      await call(action,{noticeId:item.id,...(action==='renew'?{expectedExpiresAt:ms(item.expiresAt)}:{})});
      if(user()?.uid!==currentIdentity||currentGeneration!==generation)return;
      await notices(false,action==='renew'?`ต่ออายุสตาฟปี ${item.academicYear} ให้ ${item.email} แล้ว`:`ส่งคำขอต่ออายุแล้ว รอเหรัญญิกปี ${item.academicYear} หรือแอดมินอนุมัติ`);
    }catch(error){if(user()?.uid===currentIdentity&&currentGeneration===generation){noticeMessage(error.name==='AbortError'||error instanceof TypeError||error instanceof SyntaxError?(selectedNoticeId?'ยังยืนยันผลไม่ได้ ระบบจะตรวจสอบสถานะให้อัตโนมัติ':'ยังยืนยันผลไม่ได้ กรุณารีเฟรชรายการก่อนลองอีกครั้ง'):error.message,'error');document.getElementById('retentionNoticeStatus').focus({preventScroll:true});}}
    finally{noticeWorking=false;if(user()?.uid===currentIdentity){button.textContent=label;controls.forEach(el=>el.disabled=false);}if(currentRoute!==routeGeneration&&['account-work','staff-approval'].includes(activeNoticePage()))void notices();}
  }
  async function act(button,action,params,status){
    if(busy)return;busy=true;button.disabled=true;const identity=user()?.uid;
    try{await call(action,params);if(user()?.uid===identity){status.textContent='บันทึกแล้ว';await notices();}}
    catch(error){if(user()?.uid===identity)status.textContent=error.message;}
    finally{busy=false;button.disabled=false;}
  }
  async function history(append=false){
    const status=document.getElementById('retentionHistoryStatus')||document.getElementById('retentionAdminStatus'),list=document.getElementById('retentionHistory');
    try{
      const data=await call('history',append&&historyCursor?{cursor:historyCursor}:{});
      if(!append)list.replaceChildren();status.textContent='';
      for(const item of data.items)list.append(node('li',`${date(item.at)} · ${collectionName(item.collection)} · ${item.recordId.slice(0,16)} · ${item.result==='deleted'?'ลบสำเร็จ':'ล้มเหลว'} · ${reason(item.reason)}`));
      historyCursor=data.cursor;document.getElementById('retentionHistoryMore').hidden=!historyCursor;
      if(!data.items.length&&!append)list.append(styled('li','ยังไม่มีบันทึกการลบ','retention-admin-empty'));
    }catch(error){status.textContent=error.message;}
  }
  async function admin(){
    const panel=document.getElementById('retentionAdmin');if(!panel)return;
    panel.hidden=window.sgcuSystemAdminAccess?.isAdmin()!==true;if(panel.hidden)return;
    const status=document.getElementById('retentionAdminStatus');
    try {
      const result=await call('status');
      status.textContent=result.config?`โหมด: ${{preview:'ตรวจสอบอย่างเดียว',enabled:'ลบอัตโนมัติ',paused:'หยุดไว้'}[result.config.mode]} · วันเริ่มนับข้อมูลเก่า: ${date(result.config.legacyStartedAt)}${result.lastRun?` · รอบล่าสุด ${date(result.lastRun.at)}: เข้าเกณฑ์ ${result.lastRun.candidates || 0} รายการ / ลบ ${result.lastRun.deleted} รายการ / ล้มเหลว ${result.lastRun.failed} รายการ${result.lastRun.incomplete?" · ยังตรวจไม่ครบ จะทำต่อรอบถัดไป":""}`:''}`:'ยังไม่ได้บันทึกวันที่ระบบขึ้น main จึงยังไม่มีการลบอัตโนมัติ';
      for(const button of panel.querySelectorAll('[data-retention-mode]')){const selected=button.dataset.retentionMode===result.config?.mode;button.setAttribute('aria-pressed',String(selected));button.disabled=!result.config||selected;}
      await history();
    }catch(error){status.textContent=error.message;}
  }
  document.querySelectorAll('[data-retention-mode]').forEach(button=>button.addEventListener('click',async()=>{
    if(button.dataset.retentionMode==='enabled'&&!window.confirm('เปิดลบตามนโยบายอัตโนมัติ แม้ไม่มีผู้เปิดดูรายงาน? ข้อมูลที่ลบแล้วกู้จากประวัติการลบไม่ได้'))return;
    await act(button,'mode',{mode:button.dataset.retentionMode},document.getElementById('retentionAdminStatus'));await admin();
  }));
  const retentionTabs=[...document.querySelectorAll('[data-retention-view-tab]')];
  retentionTabs.forEach((tab,index)=>{
    tab.addEventListener('click',()=>{
      if(window.sgcuSystemAdminAccess?.isAdmin()!==true)return;
      const view=tab.dataset.retentionViewTab;
      for(const button of retentionTabs){const selected=button===tab;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;button.classList.toggle('is-active',selected);}
      document.querySelectorAll('[data-retention-view]').forEach(panel=>panel.hidden=panel.dataset.retentionView!==view);
    });
    tab.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?retentionTabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+retentionTabs.length)%retentionTabs.length;
      retentionTabs[next].click();retentionTabs[next].focus();
    });
  });
  document.getElementById('retentionHistoryMore')?.addEventListener('click',()=>history(true));
  document.getElementById('retentionAdminRefresh')?.addEventListener('click',admin);

  document.getElementById('retentionNoticeRefresh')?.addEventListener('click',()=>notices());
  document.getElementById('retentionNoticeMore')?.addEventListener('click',()=>{if(visibleNoticeItems().length>noticeShown){noticeShown+=3;renderNotices();}else void notices(true);});
  document.getElementById('retentionHoldForm')?.addEventListener('submit',async event=>{
    event.preventDefault();await act(event.submitter,'hold',{path:document.getElementById('retentionCollection').value+'/'+document.getElementById('retentionHoldPath').value.trim(),hold:document.getElementById('retentionHoldValue').checked},document.getElementById('retentionHoldStatus'));
  });
  async function preview(append=false){
    const status=document.getElementById('retentionPreviewStatus'),list=document.getElementById('retentionPreviewList');
    const collection=document.getElementById('retentionCollection').value;
    const labels={keep:'ยังไม่ครบกำหนด',delete:'เข้าเกณฑ์ลบ',hold:'พักการลบ',exempt:'ยกเว้น',warning:'ใกล้หมดอายุ',suspended:'ระงับสิทธิ์'};
    try{
      const result=await call('preview',{collection,...(append&&previewCursor?{cursor:previewCursor}:{})});
      if(document.getElementById('retentionCollection').value!==collection)return;
      if(!append)list.replaceChildren();
      for(const item of result.items){
        const row=node('li',''),heading=styled('div','','retention-admin-record-heading');
        heading.append(node('strong',item.id),styled('span',labels[item.state]||'รอตรวจสอบ',`badge badge-${['delete','warning'].includes(item.state)?'pending':item.state==='suspended'?'rejected':item.state==='hold'?'reviewing':'approved'}`));
        row.append(heading);if(item.positionCode)row.append(styled('p',item.positionCode,'section-text-sm'));
        row.append(node('p',`กำหนดลบ ${date(item.deleteAt)}`),styled('p',reason(item.reason),'section-text-sm'));
        const choose=styled('button','จัดการการพัก','btn-ghost');choose.type='button';
        choose.onclick=()=>{document.getElementById('retentionHoldPath').value=item.id;document.getElementById('retentionHoldValue').checked=item.state!=='hold';document.getElementById('retentionHoldStatus').textContent='';document.getElementById('retentionHoldPath').focus();};
        row.append(choose);list.append(row);
      }
      if(!result.items.length&&!append)list.append(styled('li','ไม่มีรายการในประเภทข้อมูลนี้','retention-admin-empty'));
      previewCursor=result.cursor;document.getElementById('retentionPreviewMore').hidden=!previewCursor;status.textContent=result.note;
    }catch(error){status.textContent=error.message;}
  }
  document.getElementById('retentionCollection')?.addEventListener('change',()=>{previewCursor=null;document.getElementById('retentionPreviewList').replaceChildren();document.getElementById('retentionPreviewMore').hidden=true;document.getElementById('retentionHoldPath').value='';document.getElementById('retentionHoldStatus').textContent='';document.getElementById('retentionPreviewStatus').textContent='';});
  document.getElementById('retentionPreview')?.addEventListener('click',()=>preview());
  document.getElementById('retentionPreviewMore')?.addEventListener('click',()=>preview(true));
  document.getElementById('retentionBudgetCloseForm')?.addEventListener('submit',async event=>{
    event.preventDefault();if(!window.confirm('ยืนยันว่าคำของบประมาณนี้ดำเนินการเสร็จแล้ว? ระบบจะเริ่มนับระยะเก็บข้อมูล 2 ปีจากวันนี้'))return;
    await act(event.submitter,'closeBudget',{id:document.getElementById('retentionBudgetId').value.trim()},document.getElementById('retentionBudgetStatus'));
  });
  const activeNoticePage=()=>document.querySelector('.page-view.active')?.dataset.page;
  function activateNotices(page){
    routeGeneration++;selectedNoticeId=null;workDialog?.close();
    if(!['account-work','staff-approval'].includes(page)){generation++;focusNotice=false;const panel=document.getElementById('retentionNotices');if(panel){panel.hidden=true;document.getElementById('retentionDialogSlot')?.append(panel);}return;}
    generation++;
    noticeContext='work';
    const panel=document.getElementById('retentionNotices');
    if(!panel)return;
    panel.hidden=true;noticeItems.clear();publishWorkNotices();publishReviewNotices();noticeShown=3;noticeCursor=null;document.getElementById('retentionNoticeList').replaceChildren();noticeMessage('');
    const slot=document.getElementById('retentionDialogSlot');
    if(slot)slot.append(panel);
    void notices();
  }
  window.addEventListener('sgcu:page-active',event=>{activateNotices(event.detail?.page);if(event.detail?.page==='retention-admin-staff')void admin();});
  window.addEventListener('sgcu:staff-auth-updated',()=>{resetIdentity();if(noticeWorking)return;if(workDialog?.open)void autoRefresh();else activateNotices(activeNoticePage());});
  function resetIdentity(){
    const next=user()?.uid||null;if(next===identity)return;identity=next;generation++;routeGeneration++;historyCursor=noticeCursor=previewCursor=null;noticeItems.clear();noticeShown=3;noticeMessage('');workDialog?.close();publishWorkNotices();publishReviewNotices();
    const loading=document.getElementById('retentionNoticeLoading');if(loading)loading.hidden=true;
    for(const id of ['retentionNoticeList','retentionHistory','retentionPreviewList'])document.getElementById(id)?.replaceChildren();
    for(const id of ['retentionNotices','retentionAdmin']){const p=document.getElementById(id);if(p)p.hidden=true;}
  }
  window.addEventListener('sgcu:auth-state',resetIdentity);
  window.addEventListener('sgcu:staff-auth-updated',resetIdentity);
  window.addEventListener('sgcu:system-admin-updated',()=>{if(document.querySelector('.page-view[data-page="retention-admin-staff"].active'))void admin();});
  identity=user()?.uid||null;

})();
