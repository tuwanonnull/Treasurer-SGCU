/* A content-role model shared by every layout; fixtures never contact real services. */
(() => {
  const datasets = {
    projects: { label: 'โครงการ', primary: 'โครงการ', secondary: 'ฝ่าย / ชมรม', fields: [{label:'วงเงิน',type:'money'}, {label:'ปีการศึกษา',type:'text'}], rows: [
      {id:'p1',title:'เปิดโลกกิจกรรมนิสิต',subtitle:'องค์การบริหารสโมสรนิสิต',status:'อนุมัติแล้ว',tone:'success',values:[185000,'2569']},
      {id:'p2',title:'นิทรรศการศิลปะและวัฒนธรรมร่วมสมัยเพื่อเชื่อมความสัมพันธ์กับชุมชน',subtitle:'ชมรมศิลปะ',status:'รอพิจารณา',tone:'pending',values:[45600.5,'2569']},
      {id:'p3',title:'แลกเปลี่ยนเครื่องดนตรี',subtitle:'ชมรมดนตรี',status:'ฉบับร่าง',values:[0,'2569']},
    ]},
    bookings: { label: 'การจองห้อง', primary: 'การจอง', secondary: 'สถานที่', fields: [{label:'วันที่',type:'date'}, {label:'เวลา',type:'text'}], rows: [
      {id:'b1',title:'ประชุมเตรียมงานกิจกรรม',subtitle:'ห้องประชุม 1 · อาคารกิจกรรมนิสิต',status:'ยืนยันแล้ว',tone:'success',values:['2026-12-01','09:00–11:00']},
      {id:'b2',title:'อบรมการจัดทำเอกสารสำหรับเจ้าหน้าที่ใหม่',subtitle:'ห้องอเนกประสงค์',status:'รอตรวจสอบและยืนยันการใช้ห้อง',tone:'pending',values:['2026-12-02','13:00–16:30']},
      {id:'b3',title:'ซ้อมนำเสนอผลงาน',subtitle:'ห้องประชุม 2',status:'ยกเลิกแล้ว',values:['2026-12-03','10:00–12:00']},
    ]},
    people: { label: 'เจ้าหน้าที่', primary: 'ชื่อ', secondary: 'บทบาท', fields: [{label:'สังกัด',type:'text'}, {label:'งานที่รับผิดชอบ',type:'number'}], rows: [
      {id:'u1',title:'เจ้าหน้าที่ตัวอย่าง ก',subtitle:'ผู้ประสานงาน',status:'ปฏิบัติงาน',tone:'success',values:['ฝ่ายกิจกรรมนิสิต',4]},
      {id:'u2',title:'เจ้าหน้าที่ตัวอย่าง ข',subtitle:'ผู้ตรวจเอกสารและประสานงานการเบิกจ่าย',status:'รอยืนยัน',tone:'pending',values:['ฝ่ายเหรัญญิก',12]},
      {id:'u3',title:'เจ้าหน้าที่ตัวอย่าง ค',subtitle:'ที่ปรึกษา',values:['ส่วนกลาง',null]},
    ]},
  };
  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
  let current = datasets.projects;
  let opener;
  let tablePage = 1;
  const format = (value,field) => value == null ? '—' : field.type === 'money' ? new Intl.NumberFormat('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value) + ' บาท' : field.type === 'date' ? new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')) : String(value);
  const numberClass = field => field.type === 'money' ? 'pattern-number pattern-money' : field.type === 'number' ? 'pattern-number' : '';
  const status = row => row.status ? `<span class="pattern-status" data-tone="${row.tone || 'neutral'}">${esc(row.status)}</span>` : '';
  const title = row => `<button type="button" class="pattern-open" data-open="${row.id}" aria-haspopup="dialog">${esc(row.title)}</button>`;
  const recordCode = row => ({p:'PRJ-069-',b:'BKG-069-',u:'STAFF-'}[row.id[0]] + row.id.slice(1).padStart(3,'0'));
  const item = row => {
    const fields = current.fields.map((field,i)=>({...field,value:row.values[i]})).filter(field=>field.value!=null);
    const layout = $('card-details').value;
    return `<article class="pattern-item"><div class="pattern-item-top"><span class="pattern-code" data-slot="รหัส">${esc(recordCode(row))}</span>${row.status ? `<div class="pattern-item-status" data-slot="สถานะ">${status(row)}</div>` : ''}</div><div><h3 class="pattern-item-title" data-slot="หัวข้อหลัก">${title(row)}</h3><p class="pattern-secondary" data-slot="ข้อมูลรอง">${esc(row.subtitle)}</p></div>${fields.length ? `<dl class="pattern-facts" data-slot="รายละเอียด" data-count="${fields.length}" data-arrangement="${layout}">${fields.map(field=>`<div><dt>${esc(field.label)}</dt><dd class="${numberClass(field)}">${esc(format(field.value,field))}</dd></div>`).join('')}</dl>` : ''}</article>`;
  };
  function sampleRows() {
    if (['loading', 'empty'].includes($('scenario').value)) return [];
    if ($('scenario').value !== 'many') return current.rows;
    return Array.from({length:48}, (_, i) => {
      const row = current.rows[i % current.rows.length];
      return {...row, id:row.id[0] + (i + 1), title:row.title + ` · ${i + 1}`, values:[...row.values]};
    });
  }
  const skeleton = '<span class="pattern-skeleton" aria-hidden="true"></span>';
  function render() {
    const rows = sampleRows();
    const loading = $('scenario').value === 'loading';
    const empty = $('scenario').value === 'empty';

    $('context').textContent = `ข้อมูลจำลอง: ${current.label} · ${loading ? 'กำลังโหลด…' : rows.length + ' รายการ'} · สลับสถานะได้จากด้านบน`;
    $('cards').setAttribute('aria-busy', String(loading));
    $('cards').innerHTML = loading ? Array.from({length:3}, () => `<div class="pattern-loading-card" aria-hidden="true">${skeleton.repeat(4)}</div>`).join('') : empty ? '<div class="list-empty-state pattern-empty"><strong>ยังไม่มีรายการ</strong><p>เมื่อมีข้อมูล รายการจะแสดงที่นี่</p></div>' : rows.map(item).join('');
    $('table-title').textContent = 'รายการ'+current.label;
    const showAll = $('table-page-size').value === 'all';
    const pageSize = showAll ? Math.max(rows.length, 5) : Number($('table-page-size').value);
    $('table-pagination').hidden = showAll;
    const scrollArea = document.querySelector('.pattern-table-scroll');
    scrollArea.classList.toggle('is-scrollable', showAll);
    scrollArea.setAttribute('aria-label', showAll ? 'รายการตัวอย่าง เลื่อนดูรายการทั้งหมดได้' : 'รายการตัวอย่าง');
    scrollArea.scrollTop = 0;
    const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
    tablePage = Math.min(tablePage, pageCount);
    const start = (tablePage - 1) * pageSize;
    const visibleRows = rows.slice(start, start + pageSize);
    $('table-description').textContent = loading ? 'กำลังโหลดรายการ…' : empty ? 'ยังไม่มีข้อมูลในชุดนี้' : `แสดง ${start + 1}–${start + visibleRows.length} จาก ${rows.length} รายการ · กดรายการเพื่อดูรายละเอียด`;
    $('table-total').textContent = loading ? 'กำลังโหลด…' : `ทั้งหมด ${rows.length} รายการ`;
    $('table-page-info').textContent = loading ? 'หน้า — / —' : empty ? 'หน้า 0 / 0' : `หน้า ${tablePage} / ${pageCount}`;
    $('table-previous').disabled = tablePage === 1;
    $('table-next').disabled = tablePage === pageCount;
    $('table-export').disabled = !rows.length;
    $('table-empty').hidden = !empty;
    document.querySelector('.pattern-table-scroll').hidden = empty;
    $('table-body').setAttribute('aria-busy', String(loading));
    $('table-mobile-cards').setAttribute('aria-busy', String(loading));
    $('table-mobile-cards').innerHTML = loading ? Array.from({length:Math.min(pageSize, 5)}, () => `<div class="pattern-loading-card" aria-hidden="true">${skeleton.repeat(4)}</div>`).join('') : visibleRows.map(item).join('');
    $('table-total').classList.toggle('is-loading', loading);
    $('table-caption').textContent = `${current.label} · ข้อมูลชุดเดียวกับการ์ด`;
    $('table-head').innerHTML = `<tr><th scope="col" data-slot="หัวคอลัมน์">${current.primary}</th><th scope="col" data-slot="หัวคอลัมน์">สถานะ</th>${current.fields.map(field=>`<th scope="col" data-slot="หัวคอลัมน์" class="${numberClass(field)}">${esc(field.label)}</th>`).join('')}</tr>`;
    $('table-body').innerHTML = visibleRows.map(row=>`<tr data-record="${row.id}"><td><div data-slot="หัวข้อหลัก">${title(row)}</div><p class="pattern-secondary" data-slot="ข้อมูลรอง">${esc(row.subtitle)}</p></td><td data-slot="สถานะ">${status(row)||'—'}</td>${current.fields.map((field,i)=>`<td data-slot="${esc(field.label)}" class="${numberClass(field)}">${esc(format(row.values[i],field))}</td>`).join('')}</tr>`).join('');
    if (loading) $('table-body').innerHTML = Array.from({length:Math.min(pageSize, 5)}, () => `<tr aria-hidden="true">${Array.from({length:current.fields.length + 2}, (_, i) => `<td>${skeleton}${i === 0 ? skeleton : ''}</td>`).join('')}</tr>`).join('');
  }
  $('scenario').addEventListener('change', () => { tablePage = 1; render(); });
  $('show-sample').addEventListener('click', () => { $('scenario').value = 'ready'; tablePage = 1; render(); });
  document.querySelectorAll('[name="dataset"], [name="table-dataset"]').forEach(input=>input.addEventListener('change',()=>{current=datasets[input.value];tablePage=1;document.querySelectorAll('[name="dataset"], [name="table-dataset"]').forEach(option=>{option.checked=option.value===input.value;});render();}));
  $('table-previous').addEventListener('click',()=>{if(tablePage>1){tablePage--;render();}});
  $('table-next').addEventListener('click',()=>{if($('table-page-size').value !== 'all' && tablePage<Math.ceil(sampleRows().length/Number($('table-page-size').value))){tablePage++;render();}});
  $('table-page-size').addEventListener('change',()=>{tablePage=1;render();});
  $('table-export').addEventListener('click',()=>{
    const cell=value=>'"'+String(value ?? '').replace(/"/g,'""')+'"';
    const rows=[[current.primary,current.secondary,'สถานะ',...current.fields.map(field=>field.label)],...sampleRows().map(row=>[row.title,row.subtitle,row.status,...row.values])];
    const csv='\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='รายการ'+current.label+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  $('card-details').addEventListener('change',render);
  function showLayout() {
    document.querySelectorAll('[data-layout]').forEach(section=>{section.hidden=$('layout').value!=='all' && section.dataset.layout!==$('layout').value;});
  }
  function readLayout() {
    const layout = new URLSearchParams(location.hash.slice(1)).get('layout');
    $('layout').value = ['cards', 'table'].includes(layout) ? layout : 'all';
    showLayout();
  }
  $('layout').addEventListener('change',()=>{
    const hash = new URLSearchParams(location.hash.slice(1));
    if ($('layout').value === 'all') hash.delete('layout');
    else hash.set('layout', $('layout').value);
    history.replaceState(null, '', location.pathname + location.search + (hash.size ? '#' + hash : ''));
    showLayout();
  });
  window.addEventListener('hashchange', readLayout);
  $('anatomy').addEventListener('change',()=>{document.body.dataset.anatomy=String($('anatomy').checked);$('anatomy-guide').hidden=!$('anatomy').checked;});
  $('examples').addEventListener('click',event=>{
    const trigger=event.target.closest('[data-open]') || event.target.closest('[data-record]')?.querySelector('[data-open]');
    if(!trigger || window.getSelection()?.toString())return;
    const row=sampleRows().find(row=>row.id===trigger.dataset.open);
    opener=trigger;
    $('detail-heading').textContent='รายละเอียด'+current.label;
    $('detail-title').textContent=row.title;
    $('detail-subtitle').textContent=row.subtitle;
    $('detail-code').textContent=recordCode(row);
    $('detail-status').innerHTML=status(row);
    $('detail-status').hidden=!row.status;
    const fields=current.fields.map((field,i)=>({...field,value:row.values[i]})).filter(field=>field.value!=null);
    $('detail-fields').dataset.count=String(fields.length);
    $('detail-fields').dataset.arrangement=$('card-details').value;
    $('detail-fields').hidden=!fields.length;
    $('detail-fields').innerHTML=fields.map(field=>`<div><dt>${esc(field.label)}</dt><dd class="${numberClass(field)}">${esc(format(field.value,field))}</dd></div>`).join('');
    $('detail').classList.remove('is-closing');
    document.body.classList.add('has-layout-dialog');
    $('detail').showModal();
  });
  const dialog=$('detail');
  let closingTimer;
  function closeDetail() {
    if(!dialog.open || dialog.classList.contains('is-closing'))return;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches) { dialog.close(); return; }
    dialog.classList.add('is-closing');
    closingTimer=setTimeout(()=>dialog.close(),160);
  }
  $('close').addEventListener('click',closeDetail);
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeDetail();});
  const outside=event=>{const box=dialog.getBoundingClientRect();return event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom;};
  let backdropPress=false;
  dialog.addEventListener('pointerdown',event=>{backdropPress=event.target===dialog && outside(event);});
  dialog.addEventListener('pointercancel',()=>{backdropPress=false;});
  dialog.addEventListener('click',event=>{if(backdropPress && event.target===dialog && outside(event))closeDetail();backdropPress=false;});
  dialog.addEventListener('close',()=>{clearTimeout(closingTimer);dialog.classList.remove('is-closing');document.body.classList.remove('has-layout-dialog');opener?.focus();});
  const system=matchMedia('(prefers-color-scheme: dark)');
  function theme(){document.documentElement.dataset.theme=$('theme').value==='system'?(system.matches?'dark':'light'):$('theme').value;}
  $('theme').addEventListener('change',theme);system.addEventListener('change',theme);
  $('font').addEventListener('change',()=>document.documentElement.style.setProperty('--font-body',`"${$('font').value}", sans-serif`));
  readLayout();theme();render();
})();
