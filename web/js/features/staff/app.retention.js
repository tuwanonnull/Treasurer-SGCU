/* Retention links in work, owner details in account, and staff/admin controls. */
(function () {
  const user = () => window.sgcuAuth?.auth?.currentUser;
  let generation=0, routeGeneration=0, historyCursor=null, noticeCursor=null, previewCursor=null, identity=null;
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
        for(const [label,value] of [['บัญชี',item.email],['รหัสตำแหน่ง',item.positionCode,'half'],['สิทธิ์หมดอายุ',shortDate(item.expiresAt)],['กำหนดลบข้อมูลสตาฟ',shortDate(item.deleteAt)]]){const field=node('div','');field.append(node('dt',label),node('dd',value));facts.append(field);}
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
  const byId=id=>document.getElementById(id);
  const historyList=byId('retentionHistory'),historyDialog=byId('retentionHistoryDialog');
  const historyType=byId('retentionHistoryType'),historyResult=byId('retentionHistoryResult'),historySearch=byId('retentionHistorySearch');
  const historyStatus=byId('retentionHistoryStatus'),historyMore=byId('retentionHistoryMore'),historyRefresh=byId('retentionHistoryRefresh');
  let historyRows=[],historyRequest=0,historyLoading=false,historyLoaded=false;
  const extraTypes={staffAccounts:'ประวัติบัญชีสตาฟ',staffRetentionNotices:'การแจ้งเตือนสตาฟ',site_page_visitors:'ผู้เข้าชมรายหน้า',site_daily_unique_visitors:'ผู้เข้าชมรายวัน'};
  const historyName=item=>extraTypes[item.collection]||collectionName(item.collection);
  const resultName=item=>({deleted:'ลบสำเร็จ',failed:'ลบไม่สำเร็จ'})[item.result]||'ไม่ทราบผล';
  if(historyType){
    for(const option of byId('retentionCollection').options)historyType.append(option.cloneNode(true));
    for(const [key,name] of Object.entries(extraTypes))historyType.add(new Option(name,key));
  }
  function clearHistory(){
    if(!historyList)return;
    historyRequest++;historyRows=[];historyCursor=null;historyLoaded=historyLoading=false;
    historyDialog.close();byId('retentionHistoryDetails').replaceChildren();
    historyList.replaceChildren();historyStatus.textContent='';historyMore.hidden=true;
    historyType.value=historyResult.value=historySearch.value='';
  }
  function detailDate(value){
    if(!Number.isFinite(ms(value)))return 'ยังไม่กำหนด';
    const time=new Date(ms(value)).toLocaleTimeString('th-TH',{timeZone:'Asia/Bangkok'});
    return shortDate(value)+' เวลา '+time+' น.';
  }
  function renderDetails(key,category,status,tone,fields){
    byId('retention'+key+'Category').textContent=category;
    const details=byId('retention'+key+'Details');
    const badge=byId('retention'+key+'Badge');
    badge.className='badge badge-'+tone;
    badge.textContent=status;
    details.replaceChildren();
    for(const [label,text,kind] of fields){
      if(!text)continue;
      const group=node('div','');
      const term=node('dt',label),description=node('dd',text);
      if(kind==='copy'){
        const copy=styled('button','','retention-copy'),reference=node('span',text);
        const feedback=styled('small','','retention-copy-feedback');
        feedback.setAttribute('role','status');
        copy.type='button';copy.title='คัดลอก'+label;copy.setAttribute('aria-label',copy.title);
        copy.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1"/></svg>';
        copy.onclick=async()=>{
          try{await navigator.clipboard.writeText(text);feedback.textContent='คัดลอกแล้ว';}
          catch{window.getSelection()?.selectAllChildren(reference);feedback.textContent='เลือกข้อความแล้ว กดคัดลอกได้เลย';}
        };
        description.className='retention-reference';
        description.replaceChildren(reference,copy);
        group.append(term,description);
        const message=node('dd','');message.append(feedback);group.append(message);
        details.append(group);
        continue;
      }
      group.append(term,description);details.append(group);
    }
  }
  function showHistoryItem(item){
    renderDetails('History',historyName(item),resultName(item),item.result==='deleted'?'approved':'rejected',[
      ['วันและเวลา',detailDate(item.at)],
      ['เหตุผล',item.reason==='processing-failed'&&item.errorCode==='unavailable'?'ระบบไม่พร้อมใช้งานในขณะนั้น':reason(item.reason)],
      ['รหัสข้อผิดพลาด',item.errorCode],
      ['รหัสอ้างอิง',item.recordId,'copy']
    ]);
    historyDialog.showModal();
  }
  function renderHistory(){
    if(!historyLoaded)return;
    const query=historySearch.value.trim().toLowerCase();
    const rows=historyRows.filter(item=>(!historyType.value||item.collection===historyType.value)&&
      (!historyResult.value||item.result===historyResult.value)&&
      [historyName(item),item.recordId,reason(item.reason),item.errorCode].some(v=>String(v||'').toLowerCase().includes(query)));
    historyList.replaceChildren();
    for(const item of rows){
      const row=node('tr',''),identity=node('td',''),result=node('td','');
      const open=styled('button',historyName(item),'retention-record-link');
      open.type='button';
      const ref=item.recordId||'';
      open.setAttribute('aria-label','ดูประวัติ '+historyName(item)+' '+ref.slice(0,16));
      identity.append(open,node('small',ref.length>16?ref.slice(0,16)+'…':ref));
      result.append(styled('span',resultName(item),'badge badge-'+(item.result==='deleted'?'approved':'rejected')));
      const at=node('td',shortDate(item.at));
      if(Number.isFinite(ms(item.at)))at.append(node('small',new Date(ms(item.at)).toLocaleTimeString('th-TH',{timeZone:'Asia/Bangkok'})+' น.'));
      row.append(identity,result,at);row.onclick=()=>showHistoryItem(item);historyList.append(row);
    }
    if(!rows.length){
      const row=node('tr',''),cell=styled('td',historyRows.length?'ไม่พบประวัติที่ตรงกับตัวกรอง':'ยังไม่มีประวัติการลบ','retention-admin-empty');
      cell.colSpan=3;row.append(cell);historyList.append(row);
    }
    historyStatus.textContent=(rows.length===historyRows.length?countText(rows.length):'แสดง '+countText(rows.length)+' จาก '+countText(historyRows.length))+' รายการ'+(historyCursor?'ที่โหลดแล้ว':'')+(rows.length?' · ล่าสุดก่อน':'');
    historyMore.hidden=!historyCursor;
  }
  async function history(append=false){
    if(!historyList||historyLoading||!window.sgcuSystemAdminAccess?.isAdmin())return;
    const request=++historyRequest;
    historyLoading=historyRefresh.disabled=historyMore.disabled=true;
    historyStatus.textContent='กำลังโหลดประวัติ…';
    try{
      const data=await call('history',append&&historyCursor?{cursor:historyCursor}:{});
      if(request!==historyRequest)return;
      historyRows=append?historyRows.concat(data.items):data.items;
      historyCursor=data.cursor;historyLoaded=true;renderHistory();
    }catch(error){
      if(request===historyRequest)historyStatus.textContent='โหลดประวัติไม่สำเร็จ · '+error.message;
    }finally{
      if(request===historyRequest)historyLoading=historyRefresh.disabled=historyMore.disabled=false;
    }
  }
  historyDialog?.querySelector('.modal-close').addEventListener('click',()=>historyDialog.close());
  historyRefresh?.addEventListener('click',()=>history());
  historyType?.addEventListener('change',renderHistory);
  historyResult?.addEventListener('change',renderHistory);
  historySearch?.addEventListener('input',renderHistory);
  byId('retentionHistoryReset')?.addEventListener('click',()=>{
    historyType.value=historyResult.value=historySearch.value='';renderHistory();historySearch.focus();
  });
  const modes={preview:'ตรวจสอบอย่างเดียว',enabled:'ลบอัตโนมัติ',paused:'พักการลบ'};
  const countText=n=>Number.isFinite(n)?n.toLocaleString('th-TH'):'—';
  function summaryLink(list,title,detail,collection){
    const button=styled('button','','retention-summary-link');
    button.type='button';
    button.append(node('span',title),node('small',detail+'  ›'));
    button.onclick=()=>{
      const tab=document.getElementById(collection?'retentionRecordsTab':'retentionHistoryTab');
      if(!collection){
        historyType.value=historySearch.value='';
        historyResult.value='failed';renderHistory();
      }else{
        collectionSelect.value=collection;
        clearRecords();
      }
      tab.click();tab.focus();
    };
    list.append(button);
  }
  function renderRun(run,currentMode){
    const set=(id,value)=>document.getElementById(id).textContent=value;
    const upcoming=Object.entries(run?.deadlines?.upcoming||{}).sort((a,b)=>a[1].first-b[1].first);
    const review=Object.entries(run?.deadlines?.review||{});
    const mode=document.getElementById('retentionRunMode');
    mode.textContent=modes[currentMode]||'';
    mode.className='badge '+(currentMode==='enabled'?'badge-approved':'badge-reviewing');
    mode.title='การตั้งค่าปัจจุบัน';
    mode.hidden=!mode.textContent;
    const runAt=ms(run?.at);
    const time=Number.isFinite(runAt)?new Date(runAt).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})+' น.':'';
    set('retentionRunTime',run?[time,run.mode&&currentMode&&run.mode!==currentMode?'รอบนี้ใช้โหมด'+modes[run.mode]:'',Number.isFinite(run.scanned)?'ตรวจแล้ว '+countText(run.scanned)+' รายการ':'',Number.isFinite(run.candidates)?'เข้าเกณฑ์ลบ '+countText(run.candidates)+' รายการ':''].filter(Boolean).join(' · '):'ยังไม่มีผลตรวจ');
    set('retentionUpcoming',run?.deadlines?countText(upcoming.reduce((sum,[,g])=>sum+g.count,0)):'—');
    set('retentionReviewCount',run?.deadlines?countText(review.reduce((sum,[,n])=>sum+n,0)):'—');
    set('retentionDeleted',countText(run?.deleted));
    set('retentionFailed',countText(run?.failed));
    set('retentionRunNote',run?.incomplete?'รอบนี้ตรวจไม่ครบ ตัวเลขแสดงเฉพาะส่วนที่ตรวจแล้ว':'');
    const soon=document.getElementById('retentionUpcomingList'),check=document.getElementById('retentionReviewList');
    soon.replaceChildren();check.replaceChildren();
    for(const [key,g] of upcoming){
      const day=new Date(g.first).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'});
      summaryLink(soon,collectionName(key),day+' · '+countText(g.count)+' รายการ',key);
    }
    for(const [key,n] of review)summaryLink(check,collectionName(key),countText(n)+' รายการ',key);
    if(run?.failed)summaryLink(check,'ดูประวัติการลบ','ล้มเหลว '+countText(run.failed)+' รายการ');
    for(const list of [soon,check]){
      if(!run?.deadlines)list.append(styled('p','ยังไม่มีผลตรวจแยกประเภท','retention-admin-note'));
      else if(!list.childElementCount)list.append(styled('p','ไม่พบรายการในรอบนี้','retention-admin-note'));
    }
  }
  const toggle=document.getElementById('retentionAutoDelete'),resume=document.getElementById('retentionResume');
  const enableDialog=document.getElementById('retentionEnableDialog');
  let adminRequest=0,savingMode=false;
  async function admin(){
    const panel=document.getElementById('retentionAdmin');if(!panel||savingMode)return;
    const request=++adminRequest;
    enableDialog?.close();
    panel.hidden=window.sgcuSystemAdminAccess?.isAdmin()!==true;if(panel.hidden){clearHistory();clearRecords();return;}
    const status=document.getElementById('retentionAdminStatus'),legacy=document.getElementById('retentionLegacyDate');
    toggle.disabled=resume.disabled=true;
    status.textContent='กำลังโหลดสถานะ…';
    try {
      const {config,lastRun}=await call('status');
      if(request!==adminRequest)return;
      renderRun(lastRun,config?.mode);
      const ready=Number.isFinite(ms(config?.legacyStartedAt)),enabled=config?.mode==='enabled';
      toggle.hidden=!ready||!['enabled','preview'].includes(config.mode);
      resume.hidden=!ready||config.mode!=='paused';
      toggle.setAttribute('aria-checked',String(enabled));
      toggle.querySelector('span').textContent=enabled?'เปิด':'ปิด';
      status.textContent=!ready?'ยังไม่ได้กำหนดวันเริ่มนับข้อมูลเก่า':
        config.mode==='paused'?'ระบบเดิมพักทั้งการตรวจและการลบไว้':
        enabled?'เมื่อถึงรอบ ระบบจะลบข้อมูลที่ครบกำหนดโดยไม่ต้องรออนุมัติ':
        'ตรวจและรายงานตามรอบโดยไม่ลบข้อมูล';
      legacy.textContent=ready?'ข้อมูลเก่าเริ่มนับจาก '+new Date(ms(config.legacyStartedAt)).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'long',year:'numeric'}):'';
      toggle.disabled=resume.disabled=false;
      if(!byId('retentionRecordsPanel').hidden&&!recordsLoaded&&!recordsLoading)void preview();
      if(!byId('retentionHistoryPanel').hidden&&!historyLoaded)void history();
    }catch(error){
      if(request!==adminRequest)return;
      toggle.hidden=resume.hidden=true;
      renderRun(null);legacy.textContent='';
      document.getElementById('retentionRunTime').textContent='โหลดผลตรวจไม่ได้ กรุณารีเฟรชข้อมูล';
      status.textContent=error.message;
    }
  }
  async function changeMode(mode){
    if(savingMode||window.sgcuSystemAdminAccess?.isAdmin()!==true)return;
    const current=generation,status=document.getElementById('retentionAdminStatus');
    savingMode=true;adminRequest++;
    toggle.disabled=resume.disabled=true;
    status.textContent='กำลังบันทึก…';
    let failure;
    try{await call('mode',{mode});}catch(error){failure=error;}
    if(current!==generation)return;
    savingMode=false;
    await admin();
    if(failure&&current===generation)status.textContent='บันทึกไม่สำเร็จ · '+failure.message+' · '+status.textContent;
  }
  toggle?.addEventListener('click',()=>{
    if(toggle.getAttribute('aria-checked')==='true')void changeMode('preview');
    else enableDialog.showModal();
  });
  enableDialog?.querySelectorAll('.modal-close,.btn-ghost').forEach(button=>{
    button.addEventListener('click',()=>enableDialog.close());
  });
  enableDialog?.addEventListener('click',event=>{
    if(event.target!==enableDialog)return;
    const box=enableDialog.getBoundingClientRect();
    if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)enableDialog.close();
  });
  document.getElementById('retentionEnableConfirm')?.addEventListener('click',()=>{
    if(!enableDialog.open||toggle.disabled||toggle.hidden)return;
    enableDialog.close();
    void changeMode('enabled');
  });
  resume?.addEventListener('click',()=>changeMode('preview'));
  const retentionTabs=[...document.querySelectorAll('[data-retention-view-tab]')];
  retentionTabs.forEach((tab,index)=>{
    tab.addEventListener('click',()=>{
      if(window.sgcuSystemAdminAccess?.isAdmin()!==true)return;
      const view=tab.dataset.retentionViewTab;
      if(view==='history'&&!historyLoaded)void history();
      if(view==='records'&&!recordsLoaded&&!recordsLoading)void preview();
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
  const collectionSelect=byId('retentionCollection'),search=byId('retentionRecordSearch'),filter=byId('retentionRecordFilter');
  const recordDialog=byId('retentionRecordDialog'),holdButton=byId('retentionRecordHold'),budgetButton=byId('retentionRecordBudget');
  const recordList=byId('retentionPreviewList'),moreButton=byId('retentionPreviewMore'),recordStatus=byId('retentionPreviewStatus');
  let records=[],recordsLoaded=false,recordsLoading=false,recordRequest=0,selection=null;
  const stateOf=item=>item.manualHold?'hold':item.state==='hold'&&item.reason!=='review-hold'?'waiting':item.state;
  const recordLabels={keep:'ยังไม่ครบกำหนด',delete:'เข้าเกณฑ์ลบ',hold:'พักการลบ',waiting:'รอดำเนินการ',exempt:'ยกเว้น',warning:'ใกล้หมดอายุ',suspended:'ระงับสิทธิ์'};
  function clearRecords(){
    if(!recordList)return;
    recordRequest++;records=[];recordsLoaded=recordsLoading=false;previewCursor=null;
    recordDialog.close();selection=null;search.value=filter.value='';
    recordList.replaceChildren();moreButton.hidden=true;recordStatus.textContent='';
    byId('retentionPreviewNote').textContent='';
    byId('retentionPreview').disabled=false;
  }
  function renderRecords(){
    const query=search.value.trim().toLowerCase();
    const shown=records.filter(item=>(!filter.value||stateOf(item)===filter.value)&&
      [item.id,item.positionCode].some(value=>String(value||'').toLowerCase().includes(query)));
    recordList.replaceChildren();
    for(const item of shown){
      const state=stateOf(item),row=node('tr',''),identity=node('td',''),status=node('td','');
      const open=styled('button',item.id,'retention-record-link');
      open.type='button';open.setAttribute('aria-label','ดูรายละเอียด '+item.id+' '+(item.positionCode||''));
      identity.append(open);
      if(item.positionCode)identity.append(node('small',item.positionCode));
      const tone=recordTone(state);
      status.append(styled('span',recordLabels[state]||'รอตรวจสอบ','badge badge-'+tone));
      const deadline=node('td',state==='hold'?'พักไว้':item.deleteAt?shortDate(item.deleteAt):'—');
      deadline.dataset.label='กำหนดลบ';
      row.onclick=()=>openRecord(item);
      row.append(identity,status,deadline);recordList.append(row);
    }
    if(!shown.length){
      const row=node('tr',''),empty=styled('td',records.length?'ไม่พบรายการที่ตรงกับตัวกรอง':'ยังไม่มีรายการในประเภทนี้','retention-admin-empty');
      empty.colSpan=3;row.append(empty);recordList.append(row);
    }
    recordStatus.textContent=(shown.length===records.length?countText(shown.length):'แสดง '+countText(shown.length)+' จาก '+countText(records.length))+' รายการ'+(previewCursor?'ที่โหลดแล้ว':'')+' · เลือกรายการเพื่อดูรายละเอียด';
    moreButton.hidden=!previewCursor;
  }
  async function preview(append=false,message=''){
    if(!collectionSelect||!window.sgcuSystemAdminAccess?.isAdmin())return;
    const request=++recordRequest,collection=collectionSelect.value;
    byId('retentionListTitle').textContent=collectionName(collection);
    recordsLoading=true;moreButton.disabled=byId('retentionPreview').disabled=true;
    if(!append){records=[];recordsLoaded=false;recordList.replaceChildren();previewCursor=null;moreButton.hidden=true;}
    recordStatus.textContent='กำลังโหลดรายการ…';
    try{
      const result=await call('preview',{collection,...(append&&previewCursor?{cursor:previewCursor}:{})});
      if(request!==recordRequest)return;
      records.push(...result.items);recordsLoaded=true;previewCursor=result.cursor;
      byId('retentionPreviewNote').textContent=result.note||'';
      renderRecords();
      if(message)recordStatus.textContent=message+' · '+recordStatus.textContent;
    }catch(error){if(request===recordRequest)recordStatus.textContent=(message?message+' · ':'')+error.message;}
    finally{if(request===recordRequest){recordsLoading=false;moreButton.disabled=byId('retentionPreview').disabled=false;}}
  }
  const recordTone=state=>({delete:'pending',warning:'pending',hold:'reviewing',suspended:'rejected',waiting:'pending'})[state]||'approved';
  function openRecord(item){
    const collection=collectionSelect.value,state=stateOf(item);
    selection={collection,item};
    const staff=collection==='staffProfiles';
    const deadline=state==='hold'?'พักการลบไว้':state==='exempt'?'ไม่มีกำหนดลบ':detailDate(item.deleteAt);
    const policy=({'retention-15-months':'เก็บข้อมูล 1 ปี 3 เดือน','retention-24-months':'เก็บข้อมูล 2 ปี','staff-two-years':'เก็บข้อมูล 2 ปี และลบหลังสิทธิ์หมดอายุ 30 วัน'})[item.reason];
    renderDetails('Record',collectionName(collection),recordLabels[state]||'รอตรวจสอบ',recordTone(state),[
      ['กำหนดลบ',item.expiresAt&&item.deleteAt&&state!=='hold'?shortDate(item.deleteAt):deadline],
      ['สิทธิ์หมดอายุ',item.expiresAt?shortDate(item.expiresAt):null],
      [policy?'ระยะเก็บข้อมูล':'เหตุผล',policy||reason(item.reason)],
      [staff?'บัญชี':'รหัสรายการ',item.id,'copy'],
      ['รหัสตำแหน่ง',item.positionCode]
    ]);
    byId('retentionRecordError').textContent='';
    holdButton.hidden=state==='exempt'&&!item.manualHold;
    byId('retentionRecordHelp').textContent=staff&&!holdButton.hidden?'การพักหรือยกเลิกการพักมีผลกับทุกตำแหน่งของบัญชีนี้':'';
    holdButton.textContent=item.manualHold?'ยกเลิกการพักลบ':'พักการลบ';
    budgetButton.hidden=collection!=='budgetApprovalRequests'||item.reason!=='closure-required';
    holdButton.className=budgetButton.hidden?'btn-primary':'btn-ghost';
    byId('retentionRecordCancel').hidden=holdButton.hidden||!budgetButton.hidden;
    holdButton.disabled=budgetButton.disabled=false;
    byId('retentionRecordCancel').textContent='ปิด';
    recordDialog.showModal();
  }
  async function saveRecord(action){
    const selected=selection;
    if(!selected||!recordDialog.open||selected.saving||!window.sgcuSystemAdminAccess?.isAdmin())return;
    const {collection,item}=selected;
    if(!selected.action){
      selected.action=action;
      const budget=action==='closeBudget',button=budget?budgetButton:holdButton;
      holdButton.hidden=budget;budgetButton.hidden=!budget;
      button.textContent=budget?'ยืนยันปิดเรื่อง':item.manualHold?'ยืนยันยกเลิกการพัก':'ยืนยันพักการลบ';
      button.className='btn-primary';
      byId('retentionRecordCancel').hidden=false;
      byId('retentionRecordCancel').textContent='ยกเลิก';
      byId('retentionRecordHelp').textContent=budget?'เมื่อปิดเรื่อง ระบบจะเริ่มนับระยะเก็บข้อมูล 2 ปีจากวันนี้':
        (collection==='staffProfiles'?'ทุกตำแหน่งในบัญชีนี้':'รายการนี้')+(item.manualHold?'จะกลับเข้าสู่การตรวจตามเกณฑ์ และอาจถูกลบในรอบถัดไป':'จะไม่ถูกลบอัตโนมัติจนกว่าจะยกเลิกการพัก');
      byId('retentionRecordCancel').focus();return;
    }
    if(action!==selected.action)return;
    selected.saving=true;holdButton.disabled=budgetButton.disabled=true;
    try{
      await call(action,action==='closeBudget'?{id:item.id}:{path:collection+'/'+item.id,hold:!item.manualHold});
      if(selection!==selected)return;
      recordDialog.close();selection=null;
      await preview(false,'บันทึกแล้ว');
    }catch(error){
      if(selection!==selected)return;
      byId('retentionRecordError').textContent=error.message;
      selected.saving=false;holdButton.disabled=budgetButton.disabled=false;
    }
  }
  recordDialog?.querySelectorAll('.modal-close,#retentionRecordCancel').forEach(button=>button.onclick=()=>recordDialog.close());
  holdButton?.addEventListener('click',()=>saveRecord('hold'));
  budgetButton?.addEventListener('click',()=>saveRecord('closeBudget'));
  collectionSelect?.addEventListener('change',()=>{clearRecords();void preview();});
  byId('retentionFilterReset')?.addEventListener('click',()=>{
    search.value=filter.value='';
    if(recordsLoaded)renderRecords();
    search.focus();
  });
  search?.addEventListener('input',()=>{if(recordsLoaded)renderRecords();});
  filter?.addEventListener('change',()=>{if(recordsLoaded)renderRecords();});
  byId('retentionPreview')?.addEventListener('click',()=>preview());
  moreButton?.addEventListener('click',()=>preview(true));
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
  window.addEventListener('sgcu:page-active',event=>{enableDialog?.close();clearHistory();clearRecords();activateNotices(event.detail?.page);if(event.detail?.page==='retention-admin-staff')void admin();});
  window.addEventListener('sgcu:staff-auth-updated',()=>{resetIdentity();if(noticeWorking)return;if(workDialog?.open)void autoRefresh();else activateNotices(activeNoticePage());});
  function resetIdentity(){
    const next=user()?.uid||null;if(next===identity)return;identity=next;clearHistory();clearRecords();enableDialog?.close();adminRequest++;savingMode=false;if(toggle)toggle.hidden=resume.hidden=true;if(document.getElementById('retentionUpcomingList'))renderRun(null);generation++;routeGeneration++;historyCursor=noticeCursor=previewCursor=null;noticeItems.clear();noticeShown=3;noticeMessage('');workDialog?.close();publishWorkNotices();publishReviewNotices();
    const loading=document.getElementById('retentionNoticeLoading');if(loading)loading.hidden=true;
    for(const id of ['retentionNoticeList','retentionHistory','retentionPreviewList'])document.getElementById(id)?.replaceChildren();
    for(const id of ['retentionNotices','retentionAdmin']){const p=document.getElementById(id);if(p)p.hidden=true;}
  }
  window.addEventListener('sgcu:auth-state',resetIdentity);
  window.addEventListener('sgcu:staff-auth-updated',resetIdentity);
  window.addEventListener('sgcu:system-admin-updated',()=>{if(document.querySelector('.page-view[data-page="retention-admin-staff"].active'))void admin();});
  identity=user()?.uid||null;

})();
