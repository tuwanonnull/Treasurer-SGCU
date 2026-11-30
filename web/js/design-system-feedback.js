(() => {
  const $=id=>document.getElementById(id);
  let saving=false, loading=false;
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  $('save-form').addEventListener('submit',async event=>{
    event.preventDefault(); if(saving)return;
    saving=true;
    const outcome=$('save-outcome').value;
    $('save').disabled=true; $('record-name').readOnly=true; $('save-outcome').disabled=true;
    $('save').setAttribute('aria-busy','true');
    $('save').querySelector('.feedback-spinner').hidden=false;
    $('save-label').textContent='กำลังบันทึก…'; $('save-status').textContent='กำลังบันทึกข้อมูล';
    $('save-error').hidden=true;
    await pause(1200);
    saving=false; $('save').disabled=false; $('record-name').readOnly=false; $('save-outcome').disabled=false;
    $('save').setAttribute('aria-busy','false'); $('save').querySelector('.feedback-spinner').hidden=true;
    $('save-label').textContent='บันทึกตัวอย่าง';
    if(outcome==='error') { $('save-status').textContent=''; $('save-error').hidden=false; }
    else { $('save-status').textContent='บันทึกตัวอย่างแล้ว'; }
  });
  $('retry').addEventListener('click',async()=>{
    if(loading)return; loading=true;
    $('retry').disabled=true; $('retry').setAttribute('aria-busy','true'); $('retry').textContent='กำลังโหลด…';
    $('load-status').textContent='กำลังโหลดรายการ';
    await pause(1200);
    loading=false; $('retry').disabled=false; $('retry').setAttribute('aria-busy','false'); $('retry').textContent='ลองอีกครั้ง';
    $('load-error').hidden=true; $('retry').hidden=true; $('reset-load').hidden=false;
    $('load-status').textContent='โหลดรายการตัวอย่างสำเร็จ · 3 รายการ'; $('reset-load').focus();
  });
  $('reset-load').addEventListener('click',()=>{ $('load-error').hidden=false; $('retry').hidden=false; $('reset-load').hidden=true; $('load-status').textContent=''; $('retry').focus(); });
  const dialog=$('confirm-dialog');
  dialog.addEventListener('keydown',event=>{
    if(event.key!=='Tab')return;
    const first=$('close-confirm'), last=$('confirm-delete');
    if(event.shiftKey && document.activeElement===first) {event.preventDefault();last.focus();}
    else if(!event.shiftKey && document.activeElement===last) {event.preventDefault();first.focus();}
  });
  $('open-confirm').addEventListener('click',()=>{ dialog.returnValue=''; document.body.classList.add('has-layout-dialog'); dialog.showModal(); $('cancel-confirm').focus(); });
  for(const id of ['cancel-confirm','close-confirm']) $(id).addEventListener('click',()=>dialog.close('cancel'));
  $('confirm-delete').addEventListener('click',()=>dialog.close('confirm'));
  dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close('cancel');});
  dialog.addEventListener('close',()=>{
    document.body.classList.remove('has-layout-dialog');
    if(dialog.returnValue==='confirm') {
      $('sample-record').hidden=true; $('open-confirm').hidden=true; $('reset-record').hidden=false;
      $('delete-status').textContent='ลบรายการตัวอย่างแล้ว'; $('reset-record').focus();
    } else $('open-confirm').focus();
  });
  $('reset-record').addEventListener('click',()=>{ $('sample-record').hidden=false; $('open-confirm').hidden=false; $('reset-record').hidden=true; $('delete-status').textContent='คืนรายการตัวอย่างแล้ว'; $('open-confirm').focus(); });
  $('anatomy').addEventListener('change',()=>{ document.body.dataset.anatomy=String($('anatomy').checked); });
  $('font').addEventListener('change',()=>document.documentElement.style.setProperty('--font-body',`"${$('font').value}", sans-serif`));
  const system=matchMedia('(prefers-color-scheme: dark)');
  const theme=()=>{ document.documentElement.dataset.theme=$('theme').value==='system'?(system.matches?'dark':'light'):$('theme').value; };
  $('theme').addEventListener('change',theme); system.addEventListener('change',theme); theme();
})();
