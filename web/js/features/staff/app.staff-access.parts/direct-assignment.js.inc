  const openDirectStaffAssignment = (() => {
    const dialog=document.createElement('dialog');
    dialog.id='staffDirectAssignmentDialog';dialog.className='staff-account-detail';
    dialog.setAttribute('aria-labelledby','staffDirectAssignmentTitle');
    dialog.setAttribute('aria-describedby','staffDirectDescription');
    dialog.innerHTML=`<header class="staff-direct-header">
        <div><h2 id="staffDirectAssignmentTitle" class="modal-title">เพิ่มตำแหน่งสตาฟ</h2><p id="staffDirectDescription">มอบหมายตำแหน่งให้ผู้ใช้ โดยไม่ต้องยื่นคำขอ</p></div>
        <button id="staffDirectDismiss" class="modal-close staff-direct-dismiss" type="button" aria-label="ปิดหน้าต่างเพิ่มตำแหน่ง">×</button>
      </header>
      <form>
        <div class="staff-direct-body">
          <section class="staff-direct-section" aria-labelledby="staffDirectAccountHeading">
            <h3 id="staffDirectAccountHeading">บัญชีผู้รับตำแหน่ง</h3>
            <label for="staffDirectEmail">อีเมลผู้ใช้</label>
            <input id="staffDirectEmail" class="login-input" type="email" required autocomplete="off" inputmode="email" autocapitalize="none" spellcheck="false" placeholder="name@example.com" aria-describedby="staffDirectEmailHint">
            <p id="staffDirectEmailHint" class="staff-direct-hint">ใช้บัญชีที่เข้าสู่ระบบและยืนยันอีเมลแล้ว</p>
          </section>
          <section class="staff-direct-section" aria-labelledby="staffDirectRoleHeading">
            <h3 id="staffDirectRoleHeading">ตำแหน่งที่มอบหมาย</h3>
            <div class="staff-direct-fields">
              <div><label for="staffDirectYear">ปีการศึกษา (พ.ศ.)</label><input id="staffDirectYear" class="login-input" type="number" min="2500" max="2599" required inputmode="numeric"></div>
              <div><label for="staffDirectPosition">ตำแหน่ง</label><select id="staffDirectPosition" class="login-input" required aria-describedby="staffDirectPermissions"></select></div>
            </div>
            <div class="staff-direct-access"><h4>สิทธิ์จากตำแหน่งนี้</h4><div id="staffDirectPermissions" aria-live="polite"></div></div>
          </section>
        </div>
        <footer class="staff-direct-footer">
          <p id="staffDirectFeedback" role="status" aria-live="polite" tabindex="-1"></p>
          <div class="staff-direct-footer-row"><span class="staff-direct-hint">ตำแหน่งเดิมของผู้ใช้ยังคงอยู่</span><div class="staff-direct-actions"><button type="button" class="btn-ghost" id="staffDirectClose">ยกเลิก</button><button id="staffDirectSubmit" class="btn-primary" type="submit">เพิ่มตำแหน่ง</button></div></div>
        </footer>
      </form>`;
    document.body.append(dialog);
    const form=dialog.querySelector('form'),email=dialog.querySelector('#staffDirectEmail'),year=dialog.querySelector('#staffDirectYear'),position=dialog.querySelector('#staffDirectPosition'),feedback=dialog.querySelector('#staffDirectFeedback'),permissions=dialog.querySelector('#staffDirectPermissions');
    let busy=false,actor='',requestId='',payloadKey='';
    const close=()=>{if(!busy)dialog.close()};
    dialog.querySelector('#staffDirectClose').onclick=close;
    dialog.querySelector('#staffDirectDismiss').onclick=close;
    dialog.addEventListener('close',()=>{if(launch.isConnected&&!launch.hidden)launch.focus({preventScroll:true})});
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()});
    const outside=event=>{
      const rect=dialog.getBoundingClientRect();
      return event.target===dialog&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom);
    };
    let backdropPress=false;
    dialog.addEventListener('pointerdown',event=>{backdropPress=outside(event)});
    dialog.addEventListener('click',event=>{if(backdropPress&&outside(event))close();backdropPress=false});
    window.addEventListener('sgcu:auth-state',()=>dialog.close());
    position.onchange=()=>{
      const item=currentPositionCatalog.find(item=>item.id===position.value);
      permissions.replaceChildren();
      if(!item){permissions.textContent=currentPositionCatalog.length?'เลือกตำแหน่งเพื่อดูสิทธิ์ที่จะได้รับ':'ยังไม่มีตำแหน่งให้เลือก กรุณาตรวจรายการในตั้งค่าตำแหน่ง';return}
      const list=document.createElement('ul');list.className='staff-direct-permission-list';
      for(const page of (item.allowedPages?.length?item.allowedPages:['login'])){const badge=document.createElement('li');badge.textContent=getStaffPageLabel(page);list.append(badge)}
      permissions.append(list);
    };
    const launch=document.getElementById('staffDirectAssignmentOpen');
    const updateAccess=()=>{
      launch.hidden=!isSuperStaff();
      if(launch.hidden&&dialog.open)dialog.close();
    };
    for(const event of ['sgcu:auth-state','sgcu:system-admin-updated','sgcu:user-profile-updated','sgcu:page-active'])window.addEventListener(event,updateAccess);
    launch.onclick=()=>open();updateAccess();
    function open(targetEmail=''){
      if(busy||!isSuperStaff())return;
      actor=readCurrentUser()?.uid;form.reset();email.value=targetEmail;
      year.value=String(getCurrentAcademicYearBE());feedback.textContent='';delete feedback.dataset.state;
      position.replaceChildren(new Option('เลือกตำแหน่ง',''));
      for(const item of currentPositionCatalog)position.add(new Option(item.name,item.id));
      position.onchange();requestId='';payloadKey='';
      dialog.querySelector('#staffDirectSubmit').disabled=!currentPositionCatalog.length;
      dialog.showModal();(targetEmail?year:email).focus();
    }
    form.onsubmit=async event=>{
      event.preventDefault();if(busy||actor!==readCurrentUser()?.uid||!isSuperStaff())return;
      const input={action:'assign',email:email.value.trim().toLowerCase(),academicYear:year.value,positionId:position.value};
      const key=JSON.stringify(input);
      if(key!==payloadKey){requestId='direct-'+crypto.randomUUID();payloadKey=key}
      busy=true;form.setAttribute('aria-busy','true');dialog.querySelectorAll('input,select,button').forEach(el=>el.disabled=true);feedback.dataset.state='loading';feedback.textContent='กำลังเพิ่มตำแหน่ง กรุณารอสักครู่';dialog.querySelector('#staffDirectSubmit').textContent='กำลังบันทึก…';
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
      try{
        const current=window.sgcuAuth?.auth?.currentUser;
        if(!current||current.uid!==actor)throw Error('บัญชีเปลี่ยนแล้ว กรุณาเข้าสู่ระบบใหม่');
        const token=await current.getIdToken();
        if(readCurrentUser()?.uid!==actor)throw Error('บัญชีเปลี่ยนแล้ว กรุณาเปิดแบบฟอร์มใหม่');
        const projectId=window.sgcuAuth.auth.app.options.projectId;
        const endpoint=window.sgcuMeetingEmulator?'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/staffYears':`https://asia-southeast1-${projectId}.cloudfunctions.net/staffYears`;
        const response=await (globalThis.sgcuMigrationFetch || fetch)(endpoint,{method:'POST',signal:controller.signal,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({...input,requestId})});
        const result=await response.json();
        if(!response.ok)throw Error(result.error||'เพิ่มตำแหน่งไม่สำเร็จ');
        if(readCurrentUser()?.uid!==actor)return;
        dialog.close();setMessage(approvalMessageEl,`เพิ่มตำแหน่งให้ ${input.email} แล้ว · ${result.code}`,'#15803d');
      }catch(error){feedback.dataset.state='error';feedback.textContent=error.name==='AbortError'?'ยังยืนยันผลไม่ได้ กดเพิ่มตำแหน่งซ้ำด้วยข้อมูลเดิมเพื่อตรวจสอบผลได้':error.message;feedback.focus()}
      finally{clearTimeout(timer);busy=false;form.setAttribute('aria-busy','false');dialog.querySelectorAll('input,select,button').forEach(el=>el.disabled=false);dialog.querySelector('#staffDirectSubmit').textContent='เพิ่มตำแหน่ง'}
    };
    return open;
  })();
