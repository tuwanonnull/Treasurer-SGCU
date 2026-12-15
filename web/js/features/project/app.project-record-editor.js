/* V2 record editing. Server permissions and preview results are authoritative. */
(function(){
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
 const amount=value=>{if(value===null)return 'ไม่ระบุ';const n=BigInt(value),a=n<0n?-n:n;return `${n<0n?'-':''}${(a/100n).toLocaleString('th-TH')}.${String(a%100n).padStart(2,'0')} บาท`;};
 const day=value=>value?new Date(value+'T00:00:00Z').toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok'}):'ไม่ระบุ';
 const linkTypes={'project':'ไฟล์โครงการ','date-change':'ไฟล์เปลี่ยนวันจัด','purchase-change':'ไฟล์เปลี่ยนรายการจัดซื้อ','other':'ไฟล์อื่น ๆ'};
 const parseLinks=value=>{if(!value)return [];try{const data=JSON.parse(value);if(Array.isArray(data))return data;}catch{}return [{type:'project',title:'',url:value}];};
 const linkText=item=>(item.title?item.title+' · ':'')+(linkTypes[item.type]||'ไฟล์อื่น ๆ');
 function linkEditor(value,onChange){
  const root=node('div',undefined,'project-record-links-editor'),rows=node('div'),add=node('button','＋ เพิ่มลิงก์เอกสาร','btn-ghost'),initial=JSON.stringify(parseLinks(value));add.type='button';
  const entries=[];
  const current=()=>entries.map(({type,title,url})=>({type:type.value,title:title.value.trim(),url:url.value.trim()}));
  const sync=()=>{entries.forEach(({url})=>{let valid=!url.value;try{const parsed=new URL(url.value);valid=['http:','https:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password;}catch{}url.setCustomValidity(valid?'':'กรุณาใส่ลิงก์ http หรือ https');});add.disabled=entries.length>=20;onChange(JSON.stringify(current())===initial?value:entries.length?JSON.stringify(current()):'');};
  function append(item={type:'project',title:'',url:''},focus=false){
   const row=node('div',undefined,'project-record-link-row'),type=node('select'),title=node('input'),url=node('input'),remove=node('button','ลบลิงก์','btn-ghost');remove.type='button';
   for(const [value,label]of Object.entries(linkTypes)){const option=node('option',label);option.value=value;type.append(option);}type.value=item.type;
   title.type='text';title.maxLength=120;title.value=item.title;title.placeholder='ชื่อเอกสาร (ถ้ามี)';url.type='url';url.required=true;url.maxLength=2000;url.value=item.url;url.placeholder='https://…';
   for(const [caption,input]of [['ประเภทเอกสาร',type],['ชื่อเอกสาร',title],['ลิงก์เอกสาร',url]]){const label=node('label',caption);input.setAttribute('aria-label',caption);label.append(input);row.append(label);}
   row.append(remove);const entry={row,type,title,url};entries.push(entry);rows.append(row);row.addEventListener('input',sync);
   remove.onclick=()=>{entries.splice(entries.indexOf(entry),1);row.remove();sync();add.focus();};
   if(focus){sync();url.focus();}
  }
  parseLinks(value).forEach(item=>append(item));add.disabled=entries.length>=20;add.onclick=()=>{if(entries.length<20)append(undefined,true);};root.append(node('p','เพิ่มลิงก์ได้หลายรายการ เช่น โครงการ เปลี่ยนวันจัด หรือเปลี่ยนรายการจัดซื้อ'),rows,add);return root;
 }
 function organizationsForYear(items,year){
  const normalize=value=>{const n=Number(value);return n>0?String(n<100?n+2500:n):'';},target=normalize(year);
  return items.filter(item=>(!item.status||item.status==='active')&&(!normalize(item.academicYear||item.year||item.catalogAcademicYear)||normalize(item.academicYear||item.year||item.catalogAcademicYear)===target)).map(item=>{
   let name=item.name||item.organizationName||item.orgName||'';
   const names=item.nameByAcademicYear||item.organizationNameByAcademicYear||item.orgNameByAcademicYear||{};
   if(!normalize(item.academicYear||item.year||item.catalogAcademicYear)&&Object.keys(names).length){const entries=Object.entries(names).map(([year,value])=>[normalize(year),value]).filter(([year])=>year&&Number(year)<=Number(target)).sort((a,b)=>Number(b[0])-Number(a[0]));name=entries[0]?.[1]||'';}
   return {group:item.group||item.orgGroup||item.type||'',name};
  }).filter(item=>item.group&&item.name);
 }
 function fitEditSheet(dialog){
  const viewport=window.visualViewport;
  dialog.style.setProperty('--project-sheet-height',`${(viewport?.height||innerHeight)*.94}px`);
  dialog.style.setProperty('--project-sheet-bottom',`${Math.max(0,innerHeight-(viewport?.height||innerHeight)-(viewport?.offsetTop||0))}px`);
 }
 const fitOpenSheets=()=>document.querySelectorAll('.project-edit-dialog[open]').forEach(fitEditSheet);
 window.visualViewport?.addEventListener('resize',fitOpenSheets);
 window.visualViewport?.addEventListener('scroll',fitOpenSheets);
 window.addEventListener('resize',fitOpenSheets);
 function editDialog(title,content){
  const dialog=node('dialog',undefined,'project-edit-dialog'),header=node('div',undefined,'project-edit-dialog-header'),heading=node('h2',title),close=node('button','×','modal-close');
  heading.id='projectEdit-'+Math.random().toString(36).slice(2);dialog.setAttribute('aria-labelledby',heading.id);close.type='button';close.setAttribute('aria-label','ปิดหน้าต่างแก้ไข');close.title='ปิดหน้าต่าง';header.append(heading,close);dialog.append(header,content);
  let closing=false;
  const dismiss=async()=>{
   if(closing||!dialog.open||dialog.closest('[aria-busy="true"]'))return;
   if(matchMedia('(prefers-reduced-motion: reduce)').matches){dialog.close();return;}
   closing=true;dialog.classList.add('is-closing');dialog.inert=true;
   const style=getComputedStyle(dialog),animation=dialog.animate([{opacity:style.opacity,transform:style.transform},{opacity:0,transform:'translateY(14px)'}],{duration:180,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'});
   try{await animation.finished;}catch{}finally{if(dialog.open)dialog.close();animation.cancel();dialog.classList.remove('is-closing');dialog.inert=false;closing=false;}
  };
  close.onclick=dismiss;dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
  let backdropPress=false;
  const outside=event=>{const rect=dialog.getBoundingClientRect();return event.target===dialog&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom);};
  dialog.addEventListener('pointerdown',event=>{backdropPress=event.button===0&&outside(event);});
  dialog.addEventListener('pointercancel',()=>{backdropPress=false;});
  dialog.addEventListener('click',event=>{if(backdropPress&&outside(event))dismiss();backdropPress=false;});
  dialog.openEditor=()=>{if(closing)return;fitEditSheet(dialog);dialog.showModal();close.focus({preventScroll:true});dialog.scrollTop=0;content.scrollTop=0;};
  return dialog;
 }
 function create({project:p,state,api,run,onSaved,onDirty,initialSection='01',drafts={}}){
  const root=node('section'),nav=node('div',undefined,'tabs project-live-section-nav');root.dataset.liveId='modal-overview';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','หมวดรายละเอียดโครงการ');
  const draftGetters={};
    const layouts={
     '01':[['ข้อมูลโครงการ',['B','C','F','E','D']],['การพิจารณาและกำหนดการ',['I','J','K','L','M']],['งบประมาณและสถานะ',['N','O','H']]],
     '03':[['การโอนงบประมาณ',['Q','U','V']],['เอกสารอ้างอิง',['R','S','T']]],
     '04':[['เงินยืมและผู้รับผิดชอบ',['Y','AD','AF']],['เอกสารและกำหนดคืน',['Z','AA','AC','AB']]],
     '05':[['ผู้รับผิดชอบ',['AH','AI']],['ยอดเงินและสถานะ',['AJ','AZ','BA']],['การส่งเอกสาร',['AQ','AY','AX']]]
    };

  const editLayouts={...layouts,'01':[
   ['ข้อมูลโครงการ',['B','C']],['หน่วยงานที่รับผิดชอบ',['F','E']],
   ['ไฟล์โครงการและเอกสารประกอบ',['D']],['การพิจารณาและกำหนดการ',['I','J','K','L','M']],
   ['งบประมาณและสถานะ',['N','O','H']]
  ]};
  const categories=[['01','ข้อมูลและการอนุมัติ'],['03','โอนงบประมาณ'],['04','ยืมรองจ่าย'],['05','ปิดโครงการ']],panels=[];
  const textValue=(f,value)=>f.type==='links'?parseLinks(value).map(item=>linkText(item)+': '+item.url).join('\n')||'ไม่ระบุ':f.type==='money'?value?`${BigInt(value.split('.')[0]).toLocaleString('th-TH')}.${(value.split('.')[1]||'').padEnd(2,'0')} บาท`:'ไม่ระบุ':f.type==='date'?day(value):f.type==='percent'?value+'%':f.type==='assignee'?state.assistantAccounts?.find(a=>a.id===value)?.name||p.responsibleName||'ยังไม่มอบหมาย':value||'ไม่ระบุ';
  const modeFor=f=>p.fieldPermissions[f.column];
  const editable=f=>typeof modeFor(f)==='object'?Object.values(modeFor(f)).some(v=>v!=='denied'):modeFor(f)!=='denied';
  function addValue(list,label,value){const row=node('div');row.append(node('dt',label),node('dd',value));list.append(row);return row;}
  const sectionKinds={'01':'info','03':'transfer','04':'advance','05':'close'},icons={info:'📁',approve:'✅',transfer:'💸',advance:'🧾',close:'📚'};
  const captions={info:'ข้อมูลพื้นฐานและหน่วยงานที่รับผิดชอบโครงการ',approve:'สถานะการอนุมัติ มติที่ประชุม และกำหนดการ',transfer:'สถานะการโอนงบประมาณและเอกสารประกอบ',advance:'รายละเอียดการยืมรองจ่ายและกำหนดคืน',close:'การส่งปิดโครงการและข้อมูลการใช้จ่าย'};
  for(const [key,title]of categories){
   const panel=node('section',undefined,'project-live-info-card project-record-panel');panel.id=`projectLivePanel-${key}`;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',`projectLiveTab-${key}`);const head=node('header'),heading=node('h3',title),actions=node('div',undefined,'project-live-section-actions');head.append(heading,actions);panel.append(head);
   {const kind=sectionKinds[key],titleRow=node('div',undefined,'modal-section-header'),icon=node('span',icons[kind],'modal-section-icon icon-'+kind),copy=node('div',undefined,'modal-section-header-text');icon.setAttribute('aria-hidden','true');copy.append(heading,node('p',captions[kind],'modal-section-caption'));titleRow.append(icon,copy);head.prepend(titleRow);}

   const fields=state.recordFields.filter(f=>f.section===key),list=node('div',undefined,'project-record-fields project-record-groups');
   const displayOrder=key==='01'?['B','C','E','F','D','I','J','K','L','M','H','N','O']:fields.map(f=>f.column);
   for(const f of [...fields].sort((a,b)=>displayOrder.indexOf(a.column)-displayOrder.indexOf(b.column))){const row=addValue(list,f.label,f.column==='AI'&&!p.fields.AI&&p.legacyReviewer?p.legacyReviewer:textValue(f,p.fields[f.column]));row.dataset.column=f.column;if(f.type==='status')row.querySelector('dd').classList.add('project-live-detail-status');if(f.column==='C')row.classList.add('project-record-name');if(f.type==='note')row.classList.add('project-record-long');if(f.type==='url'&&p.fields[f.column]){try{const url=new URL(p.fields[f.column]);if(['http:','https:'].includes(url.protocol)){const link=node('a','เปิดเอกสาร','project-live-file-link');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';row.querySelector('dd').replaceChildren(link);}}catch{}}}
   const documents=list.querySelector('[data-column="D"] dd');
   if(documents&&p.fields.D){documents.replaceChildren();documents.classList.add('project-record-document-links');for(const item of parseLinks(p.fields.D)){try{const url=new URL(item.url);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)continue;const link=node('a',linkText(item),'project-live-file-link');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';documents.append(link);}catch{}}}
   if(key==='03')addValue(list,'งบประมาณหลังโอน',amount(p.money.W));
   if(key==='04')addValue(list,'ยอดเงินยืม (คำนวณอัตโนมัติ)',amount(p.money.AE));
   if(key==='05'){addValue(list,'กำหนดส่งเอกสารปิดโครงการ',day(p.derived.AK));addValue(list,'จำนวนวันที่เหลือ',p.derived.AW===null?'ไม่ระบุ':p.derived.AW+' วัน');addValue(list,'รับเพิ่ม / คืนรองจ่าย',p.derived.BB+' · '+amount(p.money.BC));for(const [col,label]of [['BH','ระยะเวลาส่งสรุป (ข้อมูลอ้างอิง)'],['BI','เลขฎีกา (ข้อมูลอ้างอิง)'],['BJ','สถานะสรุปยืมรองจ่าย (ข้อมูลอ้างอิง)'],['BK','สถานะสรุปฎีกา (ข้อมูลอ้างอิง)']])addValue(list,label,p.referenceFields?.[col]||'ไม่ระบุ');}
   if(key==='01'){
    const session=list.querySelector('[data-column="I"]');
    if(session){session.querySelector('dt').textContent='การประชุมสภา';session.querySelector('dd').textContent=[p.fields.I,p.fields.J?'สมัยที่ '+p.fields.J:'',p.fields.K?'ครั้งที่ '+p.fields.K:''].filter(Boolean).join(' · ')||'ไม่ระบุ';}
    for(const col of ['J','K'])list.querySelector(`[data-column="${col}"]`)?.remove();
   }
   const rows=[...list.children];
   for(const [name,columns] of [...(key==='01'?[['ข้อมูลโครงการ',['B','C','E','F','D']],['อนุมัติ',['H','I','L','N','O','M']]]:layouts[key]),['ข้อมูลประกอบและยอดคำนวณ',null]]){
    const selected=rows.filter(row=>row.parentElement===list&&(!columns||columns.includes(row.dataset.column)));
    if(!selected.length)continue;if(columns)selected.sort((a,b)=>columns.indexOf(a.dataset.column)-columns.indexOf(b.dataset.column));
    const group=node('section',undefined,'project-live-field-group modal-section'),values=node('dl',undefined,'project-live-field-list project-record-values modal-section-grid');
    const header=node('div',undefined,'modal-section-header'),copy=node('div',undefined,'modal-section-header-text');copy.append(node('h4',name,'modal-section-title'));
    header.append(copy);group.append(header,values);
    for(const row of selected){row.querySelector('dt').classList.add('modal-item-label');row.querySelector('dd').classList.add('modal-item-value');}
    if(key==='01'&&name==='ข้อมูลโครงการ')values.classList.add('project-record-basic-grid');values.append(...selected);list.append(group);
   }
   panel.append(list);
   const editFields=fields.filter(editable);
   if(editFields.length){
    const button=node('button','แก้ไขข้อมูล','btn-ghost');button.type='button';button.setAttribute('aria-haspopup','dialog');actions.append(button);
    const holder=node('div',undefined,'project-live-editors project-live-single-editor'),form=node('form');form.id=`recordForm-${key}`;holder.append(form);const dialog=editDialog('แก้ไข'+title,holder);head.after(dialog);button.setAttribute('aria-controls',form.id);
    const inputs=new Map(),groups=new Map();
    for(const [name,columns] of editLayouts[key]){if(!editFields.some(f=>columns.includes(f.column)))continue;const group=node('fieldset',undefined,'project-record-form-section'),legend=node('legend',name);group.append(legend);form.append(group);for(const col of columns)groups.set(col,group);}
    editFields.sort((a,b)=>editLayouts[key].flatMap(g=>g[1]).indexOf(a.column)-editLayouts[key].flatMap(g=>g[1]).indexOf(b.column));
    for(const f of editFields){
     if(f.type==='links'){
      const input=node('input');input.type='hidden';input.name=f.column;input.value=p.fields[f.column];inputs.set(f.column,input);
      const wrapper=node('div',undefined,'project-record-links-field');wrapper.append(input);
      const draftValue=drafts[key]?.changes?.[f.column]??p.fields[f.column];input.value=draftValue;
      wrapper.append(linkEditor(draftValue,value=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}));groups.get(f.column).append(wrapper);continue;
     }
     const label=node('label',f.label),input=node(['E','F'].includes(f.column)||f.type==='status'||f.type==='direction'||f.type==='assignee'?'select':f.type==='note'?'textarea':'input');input.setAttribute('aria-label',f.label);input.name=f.column;label.classList.toggle('is-wide',['D','T','AB','AX'].includes(f.column)||f.type==='note');
     if(input.tagName==='SELECT'){
      let choices;if(['E','F'].includes(f.column))choices=[p.fields[f.column]];else if(f.type==='status')choices=state.statusGroups.find(g=>g.column===f.column).values.filter(v=>modeFor(f)[v]!=='denied'||v===p.fields[f.column]);else if(f.type==='direction')choices=['','เพิ่ม','ลด'];else choices=['',...(state.assistantAccounts||[]).map(a=>a.id)];
      if(!choices.includes(p.fields[f.column]))choices.unshift(p.fields[f.column]);for(const v of choices){const option=node('option',f.type==='assignee'?state.assistantAccounts?.find(a=>a.id===v)?.name||'ยังไม่มอบหมาย':v||'ยังไม่ระบุ');option.value=v;input.append(option);}
     }else if(input.tagName==='INPUT'){input.type=f.type==='date'?'date':f.type==='url'?'url':['money','percent'].includes(f.type)?'number':'text';if(['money','percent'].includes(f.type)){input.min='0';input.step='.01';if(f.type==='percent')input.max='100';}else if(input.type==='text')input.maxLength=500;}
     if(input.tagName==='TEXTAREA')input.maxLength=4000;input.value=p.fields[f.column];input.required=['B','C'].includes(f.column);label.append(input);if(modeFor(f)==='review')label.append(node('small','ส่งให้เหรัญญิกตรวจสอบก่อนเปลี่ยนข้อมูล'));groups.get(f.column).append(label);inputs.set(f.column,input);
    }
    let loadOrganizations=async()=>{};
    if(inputs.has('E')||inputs.has('F')){
     const organization=inputs.get('E'),group=inputs.get('F'),hint=node('p',`ตัวเลือกจากทะเบียนองค์กร ปีการศึกษา ${p.year}`,'project-record-catalog-hint');(groups.get('F')||groups.get('E')).append(hint);let loaded=false,loading=false;
     const fill=(input,values,current,legacy)=>{if(!input)return;input.replaceChildren();for(const value of ['',...new Set(values.filter(Boolean))]){const option=node('option',value||'เลือกจากทะเบียนองค์กร');option.value=value;input.append(option);}if(current&&!values.includes(current)){const option=node('option',current+' (ค่าเดิม ไม่อยู่ในทะเบียนปีนี้)');option.value=current;option.disabled=true;if(legacy)input.append(option);}input.value=current;input.required=true;input.disabled=false;};
     for(const input of [organization,group])if(input)input.disabled=true;
     loadOrganizations=async()=>{if(loaded||loading)return;loading=true;hint.textContent='กำลังโหลดทะเบียนองค์กร…';try{
      if(typeof loadOrgFiltersFromPublicCache!=='function'||typeof loadOrgFiltersFromFirestore!=='function')throw Error('ทะเบียนองค์กรยังไม่พร้อม');
      const items=(await loadOrgFiltersFromPublicCache())||(await loadOrgFiltersFromFirestore())||[],rows=organizationsForYear(items,p.year);
      if(!rows.length)throw Error(`ไม่พบทะเบียนองค์กร ปีการศึกษา ${p.year}`);
      const currentGroup=group?.value??p.fields.F;
      fill(group,rows.map(row=>row.group),currentGroup,true);
      const fillNames=(current,legacy)=>fill(organization,rows.filter(row=>row.group===(group?.value??p.fields.F)).map(row=>row.name),current,legacy);
      fillNames(organization?.value??p.fields.E,true);
      if(group)group.addEventListener('change',()=>{const current=organization?.value||'',valid=rows.some(row=>row.group===group.value&&row.name===current);fillNames(valid?current:'',false);organization?.dispatchEvent(new Event('input',{bubbles:true}));});
      loaded=true;hint.textContent=`ตัวเลือกจากทะเบียนองค์กร ปีการศึกษา ${p.year} · เลือกฝ่ายเพื่อกรองผู้รับผิดชอบโครงการ`;
     }catch(error){hint.textContent=error.message+' — ปิดแล้วเปิดแก้ไขอีกครั้งเพื่อลองโหลดใหม่';}finally{loading=false;}};
    }
    const reasonLabel=node('label','เหตุผล (ไม่บังคับสำหรับข้อมูลทั่วไป)'),reason=node('textarea');reason.setAttribute('aria-label','เหตุผล');reason.required=false;reason.maxLength=1000;reasonLabel.append(reason);const reasonGroup=node('fieldset',undefined,'project-record-form-section project-record-reason-section');reasonGroup.append(node('legend','หมายเหตุการแก้ไข'),reasonLabel);form.append(reasonGroup);
    const review=node('div',undefined,'project-live-review');review.setAttribute('aria-live','polite');const footer=node('div',undefined,'project-live-form-footer'),preview=node('button','ตรวจสอบก่อนบันทึก','btn-ghost'),save=node('button','ยืนยันบันทึก','btn-primary');preview.type='button';save.type='submit';save.disabled=true;save.dataset.previewRequired='true';footer.append(preview,save);form.append(review);save.setAttribute('form',form.id);dialog.classList.add('has-fixed-actions');dialog.append(footer);
    const feedback=node('p');feedback.dataset.liveFormMessage='';feedback.setAttribute('role','status');form.append(feedback);
    const changes=()=>Object.fromEntries([...inputs].filter(([col,input])=>input.value!==p.fields[col]).map(([col,input])=>[col,input.value]));let reviewed=null;
    form.addEventListener('input',event=>{onDirty();if(event.target===reason)return;reason.required=false;reason.minLength=0;reviewed=null;save.disabled=true;save.dataset.previewRequired='true';review.replaceChildren();});
    if(drafts[key]){for(const [col,value]of Object.entries(drafts[key].changes||{}))if(inputs.has(col)){const input=inputs.get(col);if(['E','F'].includes(col)&&![...input.options].some(option=>option.value===value)){const option=node('option',value);option.value=value;input.append(option);}input.value=value;}reason.value=drafts[key].reason||'';}
    draftGetters[key]=()=>{const patch=changes();return Object.keys(patch).length||reason.value?{changes:patch,reason:reason.value,open:dialog.open}:null;};
    button.onclick=()=>{dialog.openEditor();void loadOrganizations();};
    preview.onclick=()=>{if(!form.reportValidity())return;run(async()=>{const patch=changes(),result=await api('/record-preview',{projectId:p.id,version:p.version,changes:patch});reason.required=!!result.requiresReason;reason.minLength=result.requiresReason?3:0;reason.placeholder=result.requiresReason?'ระบุเหตุผลการแก้ยอดเงินอย่างน้อย 3 ตัวอักษร':'เพิ่มเติมได้ถ้าต้องการ';review.replaceChildren(node('h4',result.mode==='review'?'ส่งให้เหรัญญิกตรวจสอบ — ข้อมูลจริงยังไม่เปลี่ยน':'ตรวจสอบก่อนบันทึก'));
     for(const item of result.changedFields){const f=state.recordFields.find(f=>f.column===item.column),row=node('div',undefined,'project-live-review-row');row.append(node('strong',item.label),node('span',textValue(f,item.before)),node('span','→ '+textValue(f,item.after)));review.append(row);}
     for(const col of Object.keys(result.after))if(result.before[col]!==result.after[col]){const row=node('div',undefined,'project-live-review-row');row.append(node('strong',state.moneyLabels[col]||col),node('span',amount(result.before[col])),node('span','→ '+amount(result.after[col])));review.append(row);}
     reviewed=JSON.stringify(patch);delete save.dataset.previewRequired;save.textContent=result.mode==='review'?'ส่งให้เหรัญญิกตรวจสอบ':'ยืนยันบันทึก';review.scrollIntoView({block:'nearest',behavior:'smooth'});});};
    form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity()||reviewed!==JSON.stringify(changes()))return;run(async()=>{await api('/record-save',{projectId:p.id,version:p.version,changes:changes(),reason:reason.value});await onSaved(key);});};
   }
   if(key==='05'){
    const legacyEntries=(p.legacyFollowups||[]).filter(item=>['true','ติดตามแล้ว'].includes(String(item.value).trim().toLowerCase()));
    const disclosure=node('section',undefined,'project-live-follow-up project-record-history-card'),header=node('header',undefined,'project-record-history-header'),heading=node('div'),title=node('h3','ประวัติติดตามเอกสาร'),count=node('span',(p.followupCount+legacyEntries.length)+' ครั้ง','project-record-history-count');
    title.append(count);heading.append(title,node('p','วันที่ ผู้ติดตาม และผลการติดตาม'));header.append(heading);disclosure.append(header);panel.append(disclosure);
    const body=node('div',undefined,'project-record-follow-body'),history=node('div',undefined,'project-record-history-list'),status=node('p','กำลังโหลดประวัติ…','project-record-history-state'),more=node('button','โหลดประวัติเพิ่ม','btn-ghost'),retry=node('button','ลองโหลดประวัติอีกครั้ง','btn-ghost');status.setAttribute('role','status');more.type=retry.type='button';more.hidden=retry.hidden=true;body.append(status,history,retry,more);disclosure.append(body);let cursor=null,loaded=false,loading=false;
    async function load(){if(loading)return;loading=true;retry.hidden=true;status.hidden=false;status.textContent='กำลังโหลดประวัติ…';try{
     const result=await api('/followups?'+new URLSearchParams({projectId:p.id,...(cursor?{after:cursor}:{})}));
     for(const item of result.items){const row=node('article',undefined,'project-record-follow-entry'),meta=node('div',undefined,'project-record-follow-meta');meta.append(node('strong',day(item.date)),node('span',item.kind==='closure'?'ติดตามส่งปิด':'ติดตามแก้ไข','project-record-follow-kind'));row.append(meta,node('p','ผู้ติดตาม: '+item.actorName,'project-record-follow-author'),node('p',item.note||'ไม่มีหมายเหตุ','project-record-follow-note'));history.append(row);}
     status.hidden=true;if(!loaded&&!result.items.length&&!legacyEntries.length){const empty=node('div',undefined,'project-record-history-empty');empty.append(node('strong','ยังไม่มีประวัติติดตาม'),node('p','เมื่อบันทึกการติดตาม รายการจะแสดงที่นี่'));history.append(empty);}
     loaded=true;cursor=result.next;more.hidden=!cursor;
    }catch(error){status.textContent=error.message;retry.hidden=false;}finally{loading=false;}}
    panel.loadFollowups=()=>{if(!loaded&&!loading)void load();};more.onclick=retry.onclick=()=>run(load,'');
    if(legacyEntries.length){const legacy=node('section',undefined,'project-record-legacy-history');legacy.append(node('h4','ประวัติจากข้อมูลเดิม'),node('p','ข้อมูลเดิมไม่ได้ระบุวันที่และชื่อผู้ติดตาม'));for(const item of legacyEntries){const closure=['AL','AM','AN','AO'],revision=['AR','AS','AT','AU'],isClosure=closure.includes(item.column),round=(isClosure?closure:revision).indexOf(item.column)+1,row=node('article',undefined,'project-record-follow-entry'),meta=node('div',undefined,'project-record-follow-meta');meta.append(node('strong','ครั้งที่ '+round),node('span',isClosure?'ติดตามส่งปิด':'ติดตามแก้ไข','project-record-follow-kind'));row.append(meta);legacy.append(row);}body.append(legacy);}
    const templates=node('section',undefined,'project-record-follow-templates');templates.append(node('h4','ข้อความสำหรับติดตาม'));
    for(const [col,label]of [['AP','ติดตามส่งปิดโครงการ'],['AV','ติดตามส่งแก้ไข']]){if(!p.derived[col])continue;const row=node('div',undefined,'project-record-template-row'),copy=node('button','คัดลอกข้อความ','btn-ghost'),text=node('div');copy.type='button';copy.setAttribute('aria-label','คัดลอกข้อความ'+label);copy.onclick=()=>run(async()=>{await navigator.clipboard.writeText(p.derived[col]);copy.textContent='คัดลอกแล้ว';setTimeout(()=>{if(copy.isConnected)copy.textContent='คัดลอกข้อความ';},2000);});text.append(node('strong',label),node('p',p.derived[col]));row.append(text,copy);templates.append(row);}if(!p.derived.AP&&!p.derived.AV)templates.append(node('p','ยังไม่มีข้อความติดตามสำหรับสถานะและกำหนดส่งปัจจุบัน','project-record-history-state'));body.append(templates);
    if(p.canFollow){
     const add=node('button','＋ บันทึกการติดตาม','btn-primary');add.type='button';add.setAttribute('aria-haspopup','dialog');header.append(add);
     const form=node('form',undefined,'project-record-follow-form');form.id='projectFollowupForm';const holder=node('div',undefined,'project-live-editors project-live-single-editor');holder.append(form);const dialog=editDialog('บันทึกการติดตามเอกสาร',holder);dialog.classList.add('has-fixed-actions');disclosure.append(dialog);add.onclick=()=>dialog.openEditor();
     const type=node('select'),date=node('input'),note=node('textarea');for(const [value,label]of [['closure','ติดตามส่งปิด'],['revision','ติดตามแก้ไข']]){const option=node('option',label);option.value=value;type.append(option);}date.type='date';date.required=true;date.value=new Date(Date.now()+7*3600000).toISOString().slice(0,10);date.max=date.value;note.maxLength=2000;note.placeholder='เช่น ติดต่อแล้ว รอเอกสารเพิ่มเติม หรือนัดส่งเอกสาร';const defaultDate=date.value;
     if(drafts.followup){type.value=drafts.followup.kind;date.value=drafts.followup.date;note.value=drafts.followup.note;}draftGetters.followup=()=>note.value||date.value!==defaultDate||type.value!=='closure'?{kind:type.value,date:date.value,note:note.value}:null;
     const fields=node('fieldset',undefined,'project-record-form-section');fields.append(node('legend','รายละเอียดการติดตาม'));form.append(fields);
     for(const [title,input]of [['ประเภทการติดตาม',type],['วันที่ติดตาม',date],['หมายเหตุการติดตาม',note]]){const label=node('label',title);input.setAttribute('aria-label',title);label.append(input);if(input===note)label.classList.add('is-wide');fields.append(label);}form.append(node('p','ผู้ติดตาม: '+state.user.name,'project-record-follow-author'));
     const feedback=node('p');feedback.dataset.liveFormMessage='';feedback.setAttribute('role','status');form.append(feedback);const footer=node('div',undefined,'project-live-form-footer'),save=node('button','บันทึกการติดตาม','btn-primary');save.type='submit';save.setAttribute('form',form.id);footer.append(save);dialog.append(footer);
     form.addEventListener('input',onDirty);form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;run(async()=>{await api('/followup-add',{projectId:p.id,version:p.version,kind:type.value,date:date.value,note:note.value});await onSaved('followup');});};
    }
   }

   panels.push(panel);root.append(panel);panel.dataset.viewTransition='';const tab=node('button',title,'tab-btn view-toggle-btn');tab.type='button';tab.id=`projectLiveTab-${key}`;tab.dataset.sectionTarget=key;tab.setAttribute('role','tab');tab.setAttribute('aria-controls',panel.id);nav.append(tab);
  }
  const tabs=[...nav.children];function select(index,focus=false){tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.classList.toggle('is-active',i===index);tab.tabIndex=i===index?0:-1;panels[i].hidden=i!==index;if(i===index)panels[i].loadFollowups?.();});if(focus)tabs[index].focus();root.closest('.project-live-modal-body')?.scrollTo(0,0);}
  tabs.forEach((tab,i)=>{tab.onclick=()=>select(i);tab.onkeydown=e=>{let n;if(['ArrowRight','ArrowDown'].includes(e.key))n=(i+1)%4;if(['ArrowLeft','ArrowUp'].includes(e.key))n=(i+3)%4;if(e.key==='Home')n=0;if(e.key==='End')n=3;if(n!==undefined){e.preventDefault();select(n,true);}};});select(Math.max(0,categories.findIndex(([key])=>key===initialSection)));
  if(p.pendingRequestId){const pending=node('section',undefined,'project-record-pending');pending.append(node('h3','คำขอรอเหรัญญิกตรวจสอบ'));root.prepend(pending);
   void api('/requests?'+new URLSearchParams({projectId:p.id,pending:'true'})).then(result=>{const request=result.items[0];if(!request)return;pending.append(node('p','ผู้เสนอ: '+request.proposerName),node('p',request.reason));for(const field of request.changedFields)pending.append(node('p',`${field.label}: ${textValue(state.recordFields.find(f=>f.column===field.column),field.before)} → ${textValue(state.recordFields.find(f=>f.column===field.column),field.after)}`));for(const col of Object.keys(request.after||{}))if(request.before[col]!==request.after[col])pending.append(node('p',`${state.moneyLabels[col]||col}: ${amount(request.before[col])} → ${amount(request.after[col])}`));if(request.baseVersion!==p.version)pending.append(node('p','ข้อมูลเปลี่ยนหลังส่งคำขอแล้ว ต้องปฏิเสธและส่งคำขอใหม่'));
    if(['head','admin'].includes(state.user.role)){const approve=node('button','อนุมัติคำขอ','btn-primary'),reject=node('button','ปฏิเสธคำขอ','btn-ghost'),reason=node('textarea');reason.setAttribute('aria-label','เหตุผลปฏิเสธ');reason.maxLength=1000;approve.type=reject.type='button';if(request.baseVersion!==p.version){approve.disabled=true;approve.dataset.previewRequired='true';}approve.onclick=()=>run(async()=>{await api('/record-approve',{projectId:p.id,requestId:request.id,version:p.version});await onSaved();});reject.onclick=()=>run(async()=>{await api('/record-reject',{projectId:p.id,requestId:request.id,reason:reason.value});await onSaved();});pending.append(reason,approve,reject);}
   }).catch(error=>pending.append(node('p',error.message)));
  }
  return {root,navigation:nav,getDrafts:excluded=>Object.fromEntries(Object.entries(draftGetters).filter(([key])=>key!==excluded).map(([key,get])=>[key,get()]).filter(([,value])=>value))};
 }
 window.sgcuProjectRecordEditor={create,editDialog};
})();
