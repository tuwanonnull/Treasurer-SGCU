/* Main-site project management: reuses the existing authenticated session. */
(function initProjectLive(){
const root=document.querySelector('.page-view[data-page="project-live-staff"]');
if(!root || root.dataset.liveMounted)return;root.dataset.liveMounted='true';
let datasetId=null;
let importController=null;
const $=id=>root.querySelector(`[data-live-id="${id}"]`), node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
let offset=0,query='',generation=0,busy=false,matchedCount=0,filterOptions=[],activeProjectId=null,modalDirty=false,pendingOnly=false;
let recordDrafts={},workFilter=null;
const workRules=import('./project-work-items.mjs');
const filters={year:'2568',group:'all',organization:'all'};
function message(text){$('message').textContent=text;$('modal-message').textContent=text;root.querySelectorAll('[data-live-form-message]').forEach(el=>el.textContent=text);}
let detailRequest=0,listScroll=[],listOpener=null,lastDetailURL='',skipBackGuard=false;
const detailParams=['project','projectCode','projectTab'];
const routeProject=()=>new URL(location.href).searchParams.get('project');
const onProjectPage=()=>root.classList.contains('active') && (!location.hash || location.hash==='#project-live-staff');
function listURL(){const url=new URL(location.href);detailParams.forEach(key=>url.searchParams.delete(key));return url;}
function rememberList(){
 listScroll=[];for(let el=root.parentElement;el;el=el.parentElement)listScroll.push([el,el.scrollLeft,el.scrollTop]);
 const scroller=document.scrollingElement;if(scroller&&!listScroll.some(([el])=>el===scroller))listScroll.push([scroller,scroller.scrollLeft,scroller.scrollTop]);
 listOpener=document.activeElement;
}
function showDetailPage(){
 const entering=$('modal').hidden;
 if(entering)rememberList();
 root.classList.add('project-detail-open');$('modal').hidden=false;updateDetailOrientation();
 if(entering){for(const [el] of listScroll)el.scrollTo({top:0,left:0,behavior:'instant'});$('modal-title').tabIndex=-1;$('modal-title').focus({preventScroll:true});}
}
function updateBreadcrumb(){
 const title=$('modal-title').textContent||'รายละเอียดโครงการ';
 $('breadcrumb-project').textContent=title;$('breadcrumb-project').title=title;$('modal-close').href=listURL().href;
}
let indicatorNav=null;
function positionTabIndicator(){
 const nav=indicatorNav,tab=nav?.querySelector('[role="tab"][aria-selected="true"]');if(!tab||!nav.getClientRects().length)return;
 nav.classList.add('has-tab-indicator');
 nav.style.setProperty('--tab-x',`${tab.offsetLeft}px`);nav.style.setProperty('--tab-y',`${tab.offsetTop}px`);
 nav.style.setProperty('--tab-width',`${tab.offsetWidth}px`);nav.style.setProperty('--tab-height',`${tab.offsetHeight}px`);
}
const indicatorObserver=typeof ResizeObserver==='function'?new ResizeObserver(positionTabIndicator):null;
function updateDetailOrientation(){
 const nav=$('modal').querySelector('[role=tablist]');nav?.setAttribute('aria-orientation','horizontal');
 if(nav!==indicatorNav){indicatorObserver?.disconnect();indicatorNav=nav;if(nav){indicatorObserver?.observe(nav);nav.querySelectorAll('[role="tab"]').forEach(tab=>indicatorObserver?.observe(tab));}}
 positionTabIndicator();updateBreadcrumb();
}
function canLeaveDetail(){
 if(busy)return false;
 return !modalDirty || confirm('มีข้อมูลที่ยังไม่ได้บันทึก ต้องการออกจากรายละเอียดโครงการหรือไม่?');
}
function closeModal(force=false,{keepURL=false,restore=true}={}){
 if(!force&&!canLeaveDetail())return false;
 detailRequest++;const wasOpen=!$('modal').hidden;
 $('modal').hidden=true;root.classList.remove('project-detail-open');recordDrafts={};activeProjectId=null;modalDirty=false;
 $('modal-body').replaceChildren();$('modal').querySelector('.project-live-section-nav')?.remove();$('detail-retry').hidden=true;
 if(!keepURL&&routeProject())history.replaceState(null,'',listURL());
 if(wasOpen&&restore){
  const opener=listOpener?.isConnected?listOpener:$('search').querySelector('input');opener?.focus({preventScroll:true});
  for(const [el,left,top] of listScroll)if(el.isConnected)el.scrollTo({left,top,behavior:'instant'});
 }
 return true;
}
$('modal-close').onclick=event=>{
 event.preventDefault();
 if(!canLeaveDetail())return;
 if(history.state?.sgcuProjectDetail){skipBackGuard=true;history.back();}
 else closeModal(true);
};
$('detail-retry').onclick=()=>operation(()=>openLinkedProject(),'');
function enterProject(p,state){
 if(activeProjectId&&!canLeaveDetail())return;
 const url=listURL();url.hash='project-live-staff';url.searchParams.set('project',p.id);url.searchParams.set('projectCode',p.code);
 history.pushState({sgcuProjectDetail:true},'',url);lastDetailURL=url.href;recordDrafts={};openProject(p,state);
}
async function openLinkedProject(listState){
 const id=routeProject();if(!id||!onProjectPage()||window.sgcuProjectHub?.unlocked===false)return;
 const request=++detailRequest,current=generation,url=new URL(location.href);
 if(!activeProjectId){$('modal-title').textContent='รายละเอียดโครงการ';$('modal-meta').textContent='';$('detail-organization').textContent='';$('detail-status-summary').hidden=true;$('detail-summary').hidden=true;$('modal-body').replaceChildren();showDetailPage();}
 lastDetailURL=url.href;$('modal-message').textContent='กำลังโหลดโครงการ…';$('detail-retry').hidden=true;
 try{
  if(id.length>200)throw Error('ลิงก์โครงการไม่ถูกต้อง');
  let state=listState,project=state?.projects.find(p=>String(p.id)===id),next=0,code=url.searchParams.get('projectCode')||'';
  while(!project){
   state=await api('?'+new URLSearchParams({q:code,year:'all',offset:next}));
   if(request!==detailRequest||current!==generation||!onProjectPage())return;
   project=state.projects.find(p=>String(p.id)===id);
   const after=(state.offset??next)+state.projects.length;
   if(project)break;
   if(!state.projects.length||after>=state.matchedCount||after<=next){if(code){code='';next=0;continue;}break;}
   next=after;
  }
  if(request!==detailRequest||current!==generation)return;
  if(!project)throw Error('ไม่พบโครงการนี้ หรือบัญชีของคุณไม่มีสิทธิ์เข้าถึง');
  openProject(project,state);
 }catch(error){
  if(current!==generation)return;
  if(request===detailRequest){$('detail-status-summary').hidden=true;$('detail-summary').hidden=true;$('modal-body').replaceChildren();$('modal').querySelector('.project-live-section-nav')?.remove();$('modal-message').textContent=error.message;$('detail-retry').hidden=false;}
  throw error;
 }
}
window.addEventListener('popstate',()=>{
 if(!onProjectPage())return;
 if(!skipBackGuard&&!$('modal').hidden&&!canLeaveDetail()){
  history.pushState({sgcuProjectDetail:true},'',lastDetailURL);return;
 }
 skipBackGuard=false;
 if(!routeProject()){closeModal(true,{keepURL:true});return;}
 recordDrafts={};modalDirty=false;activeProjectId=null;
 if(window.sgcuProjectHub?.unlocked!==false)operation(()=>openLinkedProject(),'');
});
window.addEventListener('beforeunload',event=>{if(modalDirty){event.preventDefault();event.returnValue='';}});
document.addEventListener('click',event=>{
 if($('modal').hidden||!modalDirty)return;
 const link=event.target.closest('a[data-page],button[data-page],[data-project-hub-tab]');
 if(!link || link.dataset.projectHubTab==='projects')return;
 if(!canLeaveDetail()){event.preventDefault();event.stopImmediatePropagation();}
 else if(link.dataset.page==='project-live-staff')closeModal(true);
},true);
function rememberDetailTab(){
 if($('modal').hidden||!routeProject())return;
 const tab=$('modal').querySelector('[role="tab"][aria-selected="true"]');
 if(tab){positionTabIndicator();updateBreadcrumb();const url=new URL(location.href);url.searchParams.set('projectTab',tab.dataset.sectionTarget);history.replaceState(history.state,'',url);lastDetailURL=url.href;}
}
$('modal').addEventListener('click',event=>{if(event.target.closest('[role="tab"]'))rememberDetailTab();});
$('modal').addEventListener('keydown',event=>{if(event.target.closest('[role="tab"]'))rememberDetailTab();});

function syncPagination(){ $('pagination-nav').hidden=matchedCount<=25;$('pagination-total').textContent=`ทั้งหมด ${matchedCount.toLocaleString('th-TH')} รายการ`; $('previous').disabled=busy || offset===0; $('next').disabled=busy || offset+25>=matchedCount; }
const money=n=>n===null?'—':`${n<0?'-':''}${((BigInt(n)<0n?-BigInt(n):BigInt(n))/100n).toLocaleString('th-TH')}.${String((BigInt(n)<0n?-BigInt(n):BigInt(n))%100n).padStart(2,'0')}`;
async function api(action='',body){
  const user=window.sgcuAuth?.auth?.currentUser;
  if(!user)throw Error('กรุณาเข้าสู่ระบบผ่านเมนูเข้าสู่ระบบเดิม');
  const token=await user.getIdToken();
  const response=await (globalThis.sgcuMigrationFetch || fetch)(globalThis.SGCU_APP_CONFIG.projectLive.apiUrl.replace(/\/$/,'')+action,{method:body===undefined?'GET':'POST',cache:'no-store',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json();
  if(!response.ok){if([401,403].includes(response.status)){closeModal(true);$('data').hidden=true;$('updated-meta').hidden=true;$('projects').replaceChildren();if(historyDialog?.open)historyDialog.close();$('events')?.replaceChildren();}throw Error(data.error);}
  return data;
}
async function operation(task,successMessage='',{quiet=false}={}){
  if(window.sgcuProjectHub?.unlocked===false || busy)return;busy=true;const current=generation;
  const controls=[...root.querySelectorAll('[data-project-hub-panel="projects"] input,[data-project-hub-panel="projects"] select,[data-project-hub-panel="projects"] textarea,[data-live-id="modal"] input,[data-live-id="modal"] select,[data-live-id="modal"] textarea')].map(el=>[el,el.disabled]);
  controls.forEach(([el])=>el.disabled=true);root.setAttribute('aria-busy','true');$('list-refresh').disabled=true;root.querySelectorAll('[data-project-hub-panel="projects"] button,[data-live-id="modal"] button').forEach(b=>b.disabled=true);if(!quiet)message('กำลังดำเนินการ…');
  try{await task(current);if(current===generation)message(successMessage);}
  catch(e){if(current===generation)message(e.message);}
  finally{busy=false;root.setAttribute('aria-busy','false');$('list-refresh').disabled=false;controls.forEach(([el,disabled])=>{if(el.isConnected)el.disabled=disabled;});root.querySelectorAll('[data-project-hub-panel="projects"] button,[data-live-id="modal"] button').forEach(b=>b.disabled=false);root.querySelectorAll('[data-preview-required]').forEach(b=>b.disabled=true);syncPagination();}
}
function field(form,text,element){element.setAttribute('aria-label',text);const label=node('label',text);label.append(element);form.append(label);return element;}
function editForm(p,state,status){
  const form=node('form'),output=node('div');output.className='project-live-review';output.setAttribute('aria-live','polite');form.append(node('h3',status?'เปลี่ยนสถานะ':'แก้ยอดเงิน'));
  let patch,controls=[];
  if(status){const group=field(form,'ช่องสถานะ',node('select')),value=field(form,'สถานะใหม่',node('select'));
    const groups=state.statusGroups.filter(g=>g.values.some(v=>v!==p.statuses[g.column] && state.projectStatusPermissions[p.id][g.column][v]==='direct'));
    if(!groups.length)return node('p','ไม่มีสถานะที่เปลี่ยนได้');
    for(const g of groups){const o=node('option',g.label);o.value=g.column;group.append(o);}
    const currentStatus=node('p');currentStatus.className='project-live-current-status';form.insertBefore(currentStatus,group.parentElement);value.required=true;
    const choices=()=>{currentStatus.textContent=`สถานะปัจจุบัน: ${p.statuses[group.value]||'ไม่ระบุ'}`;value.replaceChildren();const placeholder=node('option','เลือกสถานะใหม่');placeholder.value='';value.append(placeholder);for(const v of groups.find(g=>g.column===group.value).values.filter(v=>v!==p.statuses[group.value] && state.projectStatusPermissions[p.id][group.value][v]==='direct')){const o=node('option',v);o.value=v;value.append(o);}};group.onchange=choices;choices();controls=[group,value];patch=()=>({projectId:p.id,version:p.version,field:group.value,value:value.value});
  }else{const inputs={};for(const col of ['O','V','AJ']){const input=node('input');input.type='text';input.inputMode='decimal';input.value=p.money[col]===null?'':money(p.money[col]).replaceAll(',', '');input.pattern='[0-9]+([.][0-9]{1,2})?';input.title='ตัวเลขทศนิยมไม่เกิน 2 ตำแหน่ง';inputs[col]=field(form,state.moneyLabels[col],input);input.parentElement.dataset.moneyColumn=col;const previous=node('small',`ปัจจุบัน ${money(p.money[col])} บาท`);previous.id=`projectLiveCurrent-${col}`;input.setAttribute('aria-label',state.moneyLabels[col]);input.setAttribute('aria-describedby',previous.id);input.parentElement.append(previous);controls.push(input);}
    const direction=field(form,'ทิศทางโอน',node('select'));for(const v of ['','เพิ่ม','ลด']){const o=node('option',v||'ยังไม่ระบุ');o.value=v;direction.append(o);}direction.value=p.formulaInputs.transferDirection||'';direction.parentElement.dataset.moneyColumn='U';controls.push(direction);
    patch=()=>{const values={O:inputs.O.value,V:inputs.V.value,AJ:inputs.AJ.value,U:direction.value},scope=form.dataset.moneyScope;return {projectId:p.id,version:p.version,changes:Object.fromEntries((scope?(scope==='V'?['V','U']:[scope]):Object.keys(values)).map(col=>[col,values[col]]))};};
  }
  const reason=field(form,'เหตุผล / หมายเหตุ',node('textarea'));reason.maxLength=1000;if(!status){reason.required=true;reason.minLength=3;}
  const preview=node('button','ตรวจสอบก่อนบันทึก');preview.type='button';preview.className='btn-ghost';const save=node('button','ยืนยันบันทึก');save.type='submit';save.className='btn-primary';save.dataset.previewRequired='true';save.disabled=true;const footer=node('div');footer.className='project-live-form-footer';footer.append(preview,save);form.append(output,footer);
  let reviewed=null;
  const invalidate=()=>{reviewed=null;save.dataset.previewRequired='true';save.disabled=true;output.replaceChildren();};controls.forEach(control=>control.addEventListener('input',invalidate));
  preview.onclick=()=>{if(!form.reportValidity())return;operation(async current=>{const body=patch(),result=await api(status?'/status-preview':'/preview',body);if(current!==generation)return;const changes=[];
    if(status)changes.push(['สถานะ',p.statuses[body.field]||'—',body.value]);
    else if(Object.hasOwn(body.changes,'U')&&body.changes.U!==(p.formulaInputs.transferDirection||''))changes.push(['ทิศทางโอน',p.formulaInputs.transferDirection||'ยังไม่ระบุ',body.changes.U||'ยังไม่ระบุ']);
    for(const col of Object.keys(state.moneyLabels))if(result.before[col]!==result.after[col])changes.push([state.moneyLabels[col],`${money(result.before[col])} บาท`,`${money(result.after[col])} บาท`]);
    output.replaceChildren();
    if(!changes.length){reviewed=null;save.dataset.previewRequired='true';output.append(node('p','ยังไม่มีข้อมูลเปลี่ยนแปลง'));return;}
    reviewed=JSON.stringify(body);delete save.dataset.previewRequired;output.append(node('h4','ตรวจสอบก่อนบันทึก'));
    for(const [label,before,after] of changes){const row=node('div');row.className='project-live-review-row';row.append(node('strong',label),node('span',before));const next=node('span',`→ ${after}`);next.className='project-live-review-after';row.append(next);output.append(row);}
  });};
  form.onsubmit=e=>{e.preventDefault();if(reviewed!==JSON.stringify(patch()))return;operation(async()=>{const section=form.closest('[data-live-section]'),sectionId=section?.dataset.liveSection;await api(status?'/status':'/commit',{...patch(),reason:reason.value});modalDirty=false;await refresh();if(sectionId){const target=$('modal-body').querySelector(`[data-live-section="${sectionId}"]`);if(target){target.scrollIntoView({block:'start'});const heading=target.querySelector('h3');heading.tabIndex=-1;heading.focus({preventScroll:true});}}});};return form;
}
function fillOptions(id,values,label){const select=$(id),value=select.value;select.replaceChildren();for(const name of ['all',...values]){const option=node('option',name==='all'?label:name);option.value=name;select.append(option);}select.value=values.includes(value)?value:'all';}
function updateOrgOptions(){fillOptions('organization',[...new Set(filterOptions.filter(o=>$('group').value==='all'||o.group===$('group').value).map(o=>o.name).filter(Boolean))],'ทุกฝ่าย / ทุกชมรม');}
function openProject(p,state){
 const selectedSection=activeProjectId===p.id?$('modal').querySelector('[role=tab][aria-selected=true]')?.dataset.sectionTarget:(new URL(location.href).searchParams.get('projectTab')||'01');
 const detailURL=new URL(location.href);detailURL.searchParams.set('projectCode',p.code);history.replaceState(history.state,'',detailURL);lastDetailURL=detailURL.href;
 activeProjectId=p.id;modalDirty=false;$('detail-organization').textContent=p.organization||'รายละเอียดโครงการ';$('detail-status').textContent=p.statuses.H||'ยังไม่ระบุ';$('detail-status-summary').hidden=false;$('modal-title').textContent=p.name;$('modal-meta').textContent=`${p.code} · ปีการศึกษา ${p.year||2568}`;$('modal-message').textContent='';
 const metrics=$('detail-summary');metrics.replaceChildren();
 for(const [col,label]of [['O','งบอนุมัติ'],['AJ','ยอดใช้จริง'],['AE','เงินยืม'],['BC','รับเพิ่ม / คืนรองจ่าย']]){const card=node('article');card.className='card project-summary-card';const title=node('div',label),value=node('div',money(p.money[col]??null)),caption=node('div','บาท');title.className='card-title';value.className='card-value';caption.className='card-caption';card.append(title,value,caption);metrics.append(card);}metrics.hidden=false;
 if(state.recordSchemaVersion===2){
  const view=window.sgcuProjectRecordEditor.create({project:p,state,api,run:operation,onSaved:async section=>{recordDrafts=view.getDrafts(section);modalDirty=Object.keys(recordDrafts).length>0;await refresh();},onDirty:()=>modalDirty=Object.keys(view.getDrafts()).length>0,initialSection:selectedSection||'01',drafts:recordDrafts});
  $('modal').querySelector('.project-live-section-nav')?.remove();$('modal-body').before(view.navigation);$('modal-body').replaceChildren(view.root);modalDirty=Object.keys(recordDrafts).length>0;$('modal-body').onscroll=null;$('modal-body').scrollTop=0;
  $('detail-retry').hidden=true;showDetailPage();return;
 }
 const details=window.sgcuProjectLiveDetails.create(p,state);
 const overview=node('section');overview.dataset.liveId='modal-overview';
 overview.append(details);
 const editors=node('div');editors.className='project-live-editors project-live-single-editor project-live-inline-status';
 const moneyForm=editForm(p,state,false),statusForm=editForm(p,state,true);
 moneyForm.dataset.liveEditor='money';statusForm.dataset.liveEditor='status';moneyForm.hidden=true;statusForm.hidden=true;
 editors.append(moneyForm,statusForm);editors.addEventListener('input',()=>modalDirty=true);const editModal=window.sgcuProjectRecordEditor.editDialog('แก้ไขข้อมูลโครงการ',editors);overview.insertBefore(editModal,details);
 const moneyFields=[...moneyForm.querySelectorAll('[data-money-column]')],actionsBySection=new Map(),selectedActions=new Map();
 const selectorGroup=node('fieldset'),selectorLegend=node('legend','ส่วนที่ต้องการแก้ไข'),selector=node('select');
 selectorGroup.className='project-record-form-section project-live-action-picker';selector.setAttribute('aria-label','ส่วนที่ต้องการแก้ไข');selectorGroup.append(selectorLegend,selector);editors.prepend(selectorGroup);
 const footers=new Map();
 for(const [key,form] of [['money',moneyForm],['status',statusForm]]){
  if(form.tagName!=='FORM')continue;form.id=`projectLiveEditor-${key}`;
  const feedback=node('p');feedback.dataset.liveFormMessage='';feedback.setAttribute('role','status');const footer=form.querySelector('.project-live-form-footer');footer.before(feedback);footer.querySelector('[type=submit]').setAttribute('form',form.id);footer.hidden=true;editModal.append(footer);footers.set(form,footer);
 }
 editModal.classList.add('has-fixed-actions');
 const sectionForStatus={H:'01',Q:'03',Y:'04',AZ:'05',BA:'05'};
 function registerAction(section,key,label,form,column){if(!actionsBySection.has(section))actionsBySection.set(section,[]);actionsBySection.get(section).push({id:`${key}-${column}`,key,label,form,column});}
 for(const [section,column,label] of [['01','O','งบประมาณที่อนุมัติ'],['03','V','ยอดโอนงบประมาณ'],['05','AJ','ยอดใช้จริง']])registerAction(section,'money',label,moneyForm,column);
 for(const g of state.statusGroups){if([...statusForm.querySelectorAll('select[aria-label="ช่องสถานะ"] option')].some(o=>o.value===g.column))registerAction(sectionForStatus[g.column]||'01','status',g.label,statusForm,g.column);}
 let activeSection=null,activeAction=null;
 function selectAction(action){
  if(busy)return false;
  const {form,key,column}=action;
  if(key==='status'){
   const group=form.querySelector('select[aria-label="ช่องสถานะ"]');
   if(group.value!==column){
    if(form.querySelector('select[aria-label="สถานะใหม่"]').value&&!confirm('มีสถานะที่เลือกไว้แต่ยังไม่ได้บันทึก ต้องการเปลี่ยนไปแก้สถานะหมวดนี้หรือไม่?'))return false;
    group.value=column;group.dispatchEvent(new Event('change'));
    // A review of another status cannot authorize the newly selected status.
    group.dispatchEvent(new Event('input'));
   }
   group.parentElement.hidden=true;
  }else{
   if(form.dataset.moneyScope!==column){form.dataset.moneyScope=column;form.querySelector('input').dispatchEvent(new Event('input'));}
   for(const label of moneyFields)label.hidden=label.dataset.moneyColumn!==column&&!(column==='V'&&label.dataset.moneyColumn==='U');
  }
  for(const other of [moneyForm,statusForm])other.hidden=other!==form;
  for(const [other,footer]of footers)footer.hidden=other!==form;
  activeAction=action;selectedActions.set(activeSection,action.id);selector.value=action.id;return true;
 }
 selector.onchange=()=>{const action=actionsBySection.get(activeSection).find(item=>item.id===selector.value);if(!selectAction(action))selector.value=activeAction.id;};
 const navigation=node('div');navigation.className='tabs project-live-section-nav';navigation.setAttribute('role','tablist');navigation.setAttribute('aria-label','หมวดรายละเอียดโครงการ');
 const sections=[];
 const layout=details.querySelector('.project-live-info-layout');
 for(const [number,label,members] of [['01','ข้อมูลและการอนุมัติ',['01','02']],['03','โอนงบประมาณ',['03']],['04','ยืมรองจ่าย',['04']],['05','ปิดโครงการ',['05','06']]]){
  const panel=node('section');panel.className='project-live-category project-live-info-card project-record-panel';panel.dataset.viewTransition='';panel.dataset.liveCategory=number;panel.dataset.categoryLabel=label;
  const head=node('header'),titleRow=node('div'),icon=node('span'),copy=node('div'),caption=node('p'),actions=node('div'),groups=node('div');
  const appearance={'01':['info','📁','ข้อมูลพื้นฐานและหน่วยงานที่รับผิดชอบโครงการ'],'03':['transfer','💸','สถานะการโอนงบประมาณและเอกสารประกอบ'],'04':['advance','🧾','รายละเอียดการยืมรองจ่ายและกำหนดคืน'],'05':['close','📚','การส่งปิดโครงการและข้อมูลการใช้จ่าย']}[number];
  titleRow.className='modal-section-header';icon.className='modal-section-icon icon-'+appearance[0];icon.textContent=appearance[1];icon.setAttribute('aria-hidden','true');copy.className='modal-section-header-text';caption.className='modal-section-caption';caption.textContent=appearance[2];copy.append(node('h3',label),caption);titleRow.append(icon,copy);actions.className='project-live-section-actions';head.append(titleRow,actions);groups.className='project-record-fields project-record-groups';panel.append(head,groups);
  for(const member of members){const section=details.querySelector(`[data-live-section="${member}"]`);const fields=section.querySelector('.project-record-groups');if(member==='06'){const follow=node('section');follow.className='project-live-follow-up';follow.append(node('h4','การติดตามเอกสาร'),fields);groups.append(follow);}else groups.append(...fields.children);}


  const available=actionsBySection.get(number)||[];
  if(available.length){
   const edit=node('button','แก้ไขข้อมูล');edit.type='button';edit.className='btn-ghost';edit.setAttribute('aria-haspopup','dialog');editModal.id='projectLiveLegacyEditor';edit.setAttribute('aria-controls',editModal.id);actions.append(edit);
   edit.onclick=()=>{if(busy)return;const previousSection=activeSection;activeSection=number;
    const action=available.find(item=>item.id===selectedActions.get(number))||available[0];
    if(!selectAction(action)){activeSection=previousSection;return;}
    selector.replaceChildren(...available.map(item=>{const option=node('option',item.label);option.value=item.id;return option;}));selector.value=action.id;selectorGroup.hidden=available.length<2;
    editModal.querySelector('h2').textContent='แก้ไข'+label;editModal.openEditor();$('modal-message').textContent='';
   };
  }
  sections.push(panel);
 }
 layout.replaceChildren(...sections);
 function selectTab(number,focus=false){for(const section of sections){const selected=section.dataset.liveCategory===number;section.hidden=!selected;const tab=navigation.querySelector(`[data-section-target="${section.dataset.liveCategory}"]`);tab.setAttribute('aria-selected',String(selected));tab.classList.toggle('is-active',selected);tab.tabIndex=selected?0:-1;if(selected&&focus)tab.focus();}$('modal-body').scrollTop=0;}
 for(const section of sections){const number=section.dataset.liveCategory,button=node('button',section.dataset.categoryLabel);button.type='button';button.className='tab-btn view-toggle-btn';button.dataset.sectionTarget=number;button.id=`projectLiveTab-${number}`;button.setAttribute('role','tab');button.setAttribute('aria-controls',`projectLivePanel-${number}`);section.id=`projectLivePanel-${number}`;section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby',button.id);button.onclick=()=>selectTab(number);button.onkeydown=event=>{const index=sections.indexOf(section);let next;if(['ArrowRight','ArrowDown'].includes(event.key))next=(index+1)%sections.length;if(['ArrowLeft','ArrowUp'].includes(event.key))next=(index+sections.length-1)%sections.length;if(event.key==='Home')next=0;if(event.key==='End')next=sections.length-1;if(next!==undefined){event.preventDefault();selectTab(sections[next].dataset.liveCategory,true);}};navigation.append(button);}
 $('modal').querySelector('.project-live-section-nav')?.remove();$('modal-body').before(navigation);
 $('modal-body').replaceChildren(overview);$('modal-body').onscroll=null;
 selectTab(['01','03','04','05'].includes(selectedSection)?selectedSection:'01');
 $('detail-retry').hidden=true;showDetailPage();
}
let chartRequest=0;
const chartPalette=['#ec4899','#f59e0b','#8b5cf6','#14b8a6','#60a5fa','#94a3b8'];
function chartNotice(target,text){const notice=node('p',text);notice.className='project-chart-notice';target.replaceChildren(notice);}
async function renderProjectCharts(projects,state){
 const {workCategories,projectWorkItems}=await workRules;
 const statusTarget=$('status-chart'),budgetTarget=$('budget-chart');statusTarget.replaceChildren();budgetTarget.replaceChildren();
 const categories=workCategories(state.user),items=projects.flatMap(project=>projectWorkItems(project,state.user));
 $('chart-scope').title='ตามตัวกรองที่เลือก โครงการเดียวอาจมีหลายงาน';
 $('chart-scope').textContent=`${items.length.toLocaleString('th-TH')} งานตามบทบาทของคุณ · กดกราฟเพื่อดูโครงการ`;
 if(state.recordSchemaVersion!==2){chartNotice(statusTarget,'มุมมองงานตามบทบาทใช้กับข้อมูลโครงการรุ่นใหม่');}
 else if(!categories.length){chartNotice(statusTarget,'ไม่มีงานที่ต้องดำเนินการสำหรับบทบาทนี้');}
 else {
  const counts=categories.map(category=>items.filter(item=>item.category===category.id).length);
  const maximum=Math.max(1,...counts),step=Math.max(1,Math.ceil(maximum/4)),scale=step*4;
  const chart=node('div'),list=node('ul'),axis=node('div');chart.className='project-work-chart';list.className='project-work-chart-rows';axis.className='project-work-chart-axis';axis.setAttribute('aria-hidden','true');
  for(let tick=0;tick<=4;tick++)axis.append(node('span',(tick*step).toLocaleString('th-TH')));
  categories.forEach((category,index)=>{const count=counts[index],row=node('li'),button=node('button'),label=node('span',category.label),value=node('strong',count.toLocaleString('th-TH')),plot=node('span'),bar=node('span');
   button.type='button';button.disabled=busy;button.dataset.workCategory=category.id;button.setAttribute('aria-pressed',String(workFilter===category.id));button.setAttribute('aria-controls','project-live-projects');button.setAttribute('aria-label',`${category.label} ${count} งาน`);label.className='project-work-chart-label';value.className='project-work-count';if(!count)button.classList.add('is-empty');
   plot.className='project-work-chart-plot';plot.setAttribute('aria-hidden','true');bar.className='project-work-chart-bar';bar.style.width=`${count/scale*100}%`;plot.append(bar);
   button.append(label,plot,value);button.onclick=()=>selectWorkFilter(category.id);row.append(button);list.append(row);
  });chart.append(list,axis);statusTarget.append(chart);
  if(!items.length){const empty=node('p','ไม่มีงานค้างตามบทบาทและตัวกรองที่เลือก');empty.className='project-work-note';statusTarget.append(empty);}
 }
 if(!projects.length){chartNotice(budgetTarget,'ไม่มีข้อมูลงบประมาณตามตัวกรองที่เลือก');return;}
 const groups=new Map();for(const project of projects){const amount=Number(project.money?.O);if(project.statuses?.H!=='อนุมัติโครงการ'||!Number.isFinite(amount)||amount<=0)continue;const label=project.organizationGroup||'ไม่ระบุประเภทองค์กร';groups.set(label,(groups.get(label)||0)+amount);}
 let budgets=[...groups].sort((a,b)=>b[1]-a[1]);if(budgets.length>6)budgets=[...budgets.slice(0,5),['ประเภทองค์กรอื่น ๆ',budgets.slice(5).reduce((sum,[,amount])=>sum+amount,0)]];
 const total=budgets.reduce((sum,[,amount])=>sum+amount,0);if(!total){chartNotice(budgetTarget,'ยังไม่มีวงเงินของโครงการที่ได้รับอนุมัติ');return;}
 const ring=node('div'),center=node('div'),legend=node('ul');ring.className='project-chart-donut';ring.setAttribute('aria-hidden','true');center.append(node('span','งบอนุมัติรวม'),node('strong',(total/100).toLocaleString('th-TH',{maximumFractionDigits:2})),node('span','บาท'));ring.append(center);legend.className='project-chart-legend';let cumulative=0;const stops=[];
 budgets.forEach(([label,amount],i)=>{const from=cumulative;cumulative+=amount/total*100;stops.push(`${chartPalette[i]} ${from}% ${cumulative}%`);const row=node('li'),swatch=node('span'),copy=node('div');swatch.className='project-chart-swatch';swatch.style.background=chartPalette[i];swatch.setAttribute('aria-hidden','true');const metrics=node('strong'),amountText=node('span',`${(amount/100).toLocaleString('th-TH',{maximumFractionDigits:2})} บาท`),percent=node('span',`${(amount/total*100).toFixed(1)}%`);amountText.className='project-budget-amount';percent.className='project-budget-percent';metrics.append(amountText,percent);copy.append(node('span',label),metrics);row.append(swatch,copy);legend.append(row);});ring.style.background=`conic-gradient(${stops.join(',')})`;budgetTarget.append(ring,legend);
}
async function collectProjectPages(state,params,current){
 const projects=[];for(let pageOffset=0;pageOffset<state.matchedCount;pageOffset+=25){
  const page=pageOffset===(state.offset??0)?state:await api('?'+new URLSearchParams({...params,offset:pageOffset}));
  if(current!==generation)return null;
  if(page.matchedCount!==state.matchedCount||!page.projects.length)throw Error('ข้อมูลเปลี่ยนระหว่างโหลด กรุณาลองอีกครั้ง');projects.push(...page.projects);
 }
 if(new Set(projects.map(p=>p.id)).size!==state.matchedCount)throw Error('ข้อมูลเปลี่ยนระหว่างโหลด กรุณาลองอีกครั้ง');return projects;
}
async function loadProjectCharts(state,readyProjects){
 const request=++chartRequest,current=generation,params={q:query,...filters,...(pendingOnly?{pending:'true'}:{})};
 chartNotice($('status-chart'),'กำลังโหลดงานที่ต้องดำเนินการ…');chartNotice($('budget-chart'),'กำลังโหลดงบประมาณ…');$('chart-scope').textContent='ข้อมูลตามบทบาทและตัวกรองที่เลือก';
 try{
  const projects=readyProjects||await collectProjectPages(state,params,current);
  if(!projects||request!==chartRequest||current!==generation)return;
  await workRules;if(request!==chartRequest||current!==generation)return;
  await renderProjectCharts(projects,state);
 }catch(error){if(request!==chartRequest||current!==generation)return;chartNotice($('status-chart'),error.message);chartNotice($('budget-chart'),'ยังโหลดข้อมูลกราฟไม่ครบ');const retry=node('button','โหลดอีกครั้ง');retry.type='button';retry.className='btn-ghost';retry.onclick=()=>loadProjectCharts(state);$('status-chart').append(retry);}
}
async function selectWorkFilter(id){
 if(busy)return;const previous=workFilter,previousPending=pendingOnly,previousOffset=offset;workFilter=id;pendingOnly=false;offset=0;
 await operation(async()=>{try{await refresh();$('work-filter').scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}catch(error){workFilter=previous;pendingOnly=previousPending;offset=previousOffset;throw error;}},'',{quiet:true});
}
$('work-filter-clear').onclick=()=>selectWorkFilter(null);
async function refresh(){
 const firstLoad=$('data').hidden;
 $('list-skeleton').hidden=!firstLoad;
 $('data').setAttribute('aria-busy','true');
 $('loading-status').textContent=firstLoad?'กำลังโหลดโครงการ…':'';
 message(firstLoad?'':'กำลังอัปเดตโครงการ…');
 try{await refreshProjects();}
 finally{$('list-skeleton').hidden=true;$('loading-status').textContent='';$('data').setAttribute('aria-busy','false');}
}
async function refreshProjects(){const current=generation,requestedOffset=offset,params={q:query,...filters,...(pendingOnly?{pending:'true'}:{})};let state=await api('?'+new URLSearchParams({...params,offset}));if(current!==generation)return;
 const chartState=state;let chartProjects;
 if(workFilter){
  chartProjects=await collectProjectPages(state,params,current);if(!chartProjects||current!==generation)return;
  const {projectWorkItems}=await workRules;if(current!==generation)return;
  const matched=chartProjects.filter(project=>projectWorkItems(project,state.user).some(item=>item.category===workFilter));
  const pageOffset=Math.min(requestedOffset,Math.max(0,Math.ceil(matched.length/25)-1)*25);
  state={...state,matchedCount:matched.length,offset:pageOffset,projects:matched.slice(pageOffset,pageOffset+25)};
 }
 const {WORK_CATEGORIES}=await workRules;if(current!==generation)return;
 $('work-filter').hidden=!workFilter;$('work-filter-label').textContent=WORK_CATEGORIES.find(item=>item.id===workFilter)?.label||'';

 offset=state.offset??offset;
 $('list-filters').hidden=state.recordSchemaVersion!==2;
 if(state.recordSchemaVersion===2){$('history').hidden=state.user.role==='assistant';$('backup').hidden=!['head','admin'].includes(state.user.role);let toggle=$('pending-only');if(!toggle){toggle=node('button');toggle.type='button';toggle.className='tab-btn view-toggle-btn';toggle.dataset.liveId='pending-only';$('list-filters').append(toggle);toggle.setAttribute('aria-controls','project-live-projects');toggle.onclick=()=>changeListMode(true);}toggle.textContent=`คำขอรอตรวจ (${state.pendingRequestsCount||0})`;toggle.setAttribute('aria-pressed',String(pendingOnly));$('all-projects').setAttribute('aria-pressed',String(!pendingOnly));toggle.classList.toggle('is-active',pendingOnly);$('all-projects').classList.toggle('is-active',!pendingOnly);$('list-filters').dataset.pending=String(pendingOnly);}

 filterOptions=state.filterOptions?.organizations||[];
 fillOptions('group',[...new Set(filterOptions.map(o=>o.group).filter(Boolean))],'ทุกประเภทองค์กร');updateOrgOptions();
  $('data').hidden=false;$('updated-meta').hidden=false;$('updated-at').textContent=new Date().toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'});$('admin').hidden=state.user.role!=='admin';datasetId=state.datasetId;$('events')?.replaceChildren();
  if(!importController&&$('import')){const {mountProjectImport}=await import('./project-import-ui.mjs');if(current!==generation)return;importController=mountProjectImport($('import'),{api,onSaved:()=>refresh()});}
  importController?.setContext(state.recordSchemaVersion===2&&['head','admin'].includes(state.user.role)?{datasetId,uid:window.sgcuAuth?.auth?.currentUser?.uid}:null);
  $('management').hidden=$('admin').hidden&&$('import').hidden;
  matchedCount=state.matchedCount;
  $('total').textContent=state.totalCount.toLocaleString('th-TH');$('matched').textContent=matchedCount.toLocaleString('th-TH');
  $('page').textContent=`หน้า ${Math.floor(offset/25)+1} / ${Math.max(1,Math.ceil(matchedCount/25))}`;
  $('list-more').hidden=$('history').hidden && $('backup').hidden;
  $('clear').hidden=!workFilter && !pendingOnly && !query && filters.year==='2568' && filters.group==='all' && filters.organization==='all';$('empty').hidden=matchedCount!==0;const noPending=pendingOnly && !state.pendingRequestsCount;
  const filtered=!!workFilter||!!query||filters.group!=='all'||filters.organization!=='all'||filters.year!=='2568';
  $('empty').dataset.kind=noPending?'complete':'search';
  $('empty').querySelector('h3').textContent=workFilter?'ไม่มีโครงการในหมวดงานนี้':noPending?'ไม่มีคำขอรอตรวจ':pendingOnly?'ไม่พบคำขอที่ตรงกับตัวกรอง':filtered?'ไม่พบโครงการที่ตรงกับการค้นหา':'ยังไม่มีโครงการ';
  $('empty').querySelector('p').textContent=noPending?'เมื่อมีคำขอแก้ไขที่รอการตรวจสอบ จะแสดงที่นี่':filtered?'ลองเปลี่ยนคำค้นหาหรือล้างตัวกรองเพื่อดูรายการอีกครั้ง':'โครงการจะแสดงที่นี่เมื่อมีข้อมูลในระบบ';
  $('empty-action').textContent=noPending?'ดูโครงการทั้งหมด':'ล้างตัวกรอง';$('empty-action').hidden=!noPending&&!filtered;
  root.querySelector('.project-live-columns').hidden=matchedCount===0;
  syncPagination();
  const b=state.automaticBackup;$('backup-status').textContent=b?.backupAt?`สำรองนอกเครื่องล่าสุด ${new Date(b.backupAt).toLocaleString('th-TH')} ${b.failed||b.overdue?'· ต้องตรวจสำรอง':''} · เก็บในพื้นที่ส่วนตัวบนคลาวด์`:'ยังไม่มีชุดสำรองอัตโนมัติที่ตรวจผ่าน';
  $('projects').replaceChildren();root.querySelector('.project-live-table').scrollTop=0;for(const p of state.projects){
    const row=node('button');row.type='button';row.dataset.projectId=p.id;row.className='project-live-row';row.setAttribute('aria-label',`ดูรายละเอียดและดำเนินการ ${p.code} ${p.name}`);
    const code=node('span',p.code);code.className='project-live-code';const title=node('span',p.name);title.className='project-live-name';
    const heading=node('span'),meta=node('span'),organization=node('span',p.organization||'ยังไม่ระบุหน่วยงาน');heading.className='project-live-card-heading';meta.className='project-live-row-meta';organization.className='project-live-row-org';meta.append(code,organization);heading.append(title,meta);
    const budget=node('span'),budgetLabel=node('span','งบอนุมัติ'),budgetValue=node('strong',money(p.money.O)),budgetUnit=node('span','บาท');budget.className='project-live-row-budget';budgetLabel.className='project-live-budget-label';budgetUnit.className='project-live-budget-unit';budget.append(budgetLabel,budgetValue,budgetUnit);
    const statuses=node('span');statuses.className='project-live-statuses';
    const approval=node('span',p.statuses.H||'ยังไม่ระบุสถานะอนุมัติ');approval.className='project-live-primary-status';approval.dataset.status=p.statuses.H==='อนุมัติโครงการ'?'approved':p.statuses.H==='ยกเลิกโครงการ'?'cancelled':'pending';statuses.append(approval);
    if(p.statuses.AZ){const closure=node('span','ปิดโครงการ · '+p.statuses.AZ);closure.className='project-live-secondary-status';statuses.append(closure);}
    statuses.title=state.statusGroups.map(g=>`${g.label}: ${p.statuses[g.column]||'ไม่ระบุ'}`).join('\n');
    if(p.pendingRequestId){const pending=node('span','รอตรวจแก้ข้อมูล');pending.className='pill pill-soft-pink';statuses.append(pending);}
    row.append(heading,statuses,budget);row.onclick=()=>enterProject(p,state);$('projects').append(row);
  }
  loadProjectCharts(chartState,chartProjects);
  if(routeProject())await openLinkedProject(state);
}
function applyFilters(){if(busy)return;query=$('query').value.trim();for(const key of Object.keys(filters))filters[key]=$(key).value;offset=0;operation(refresh,'');}
$('clear').onclick=()=>{if(busy)return;workFilter=null;pendingOnly=false;$('query').value='';$('year').value='2568';$('group').value='all';updateOrgOptions();$('organization').value='all';applyFilters();};
$('group').onchange=()=>{updateOrgOptions();applyFilters();};$('organization').onchange=applyFilters;$('year').onchange=applyFilters;
$('search').onsubmit=e=>{e.preventDefault();applyFilters();};
$('list-more').addEventListener('click',event=>{if(event.target.closest('button'))$('list-more').open=false;});
document.addEventListener('click',event=>{if(!$('list-more').contains(event.target))$('list-more').open=false;});
$('list-more').addEventListener('keydown',event=>{if(event.key==='Escape'){$('list-more').open=false;$('list-more').querySelector('summary').focus();}});
window.sgcuPullRefresh?.register('project-live-staff', refresh, () =>
 !busy && !$('data').hidden && Boolean($('list-refresh').getClientRects().length));
$('list-refresh').onclick=()=>operation(refresh,'');
async function changeListMode(pending){
 if(busy||(pendingOnly===pending&&!workFilter))return;
 workFilter=null;
 const previous=pendingOnly,previousOffset=offset,table=root.querySelector('.project-live-table'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const fromHeight=table.getBoundingClientRect().height;
 const select=value=>{$('list-filters').dataset.pending=String(value);for(const [id,active] of [['all-projects',!value],['pending-only',value]]){const button=$(id);button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active));}};
 pendingOnly=pending;offset=0;select(pending);root.classList.add('project-list-switching');
 if(!reduce){table.style.height=fromHeight+'px';table.style.overflow='clip';}
 await operation(async()=>{
  try{
   await refresh();
   if(!reduce){
    table.style.height='';const toHeight=table.getBoundingClientRect().height;table.style.height=fromHeight+'px';
    const resize=table.animate([{height:fromHeight+'px'},{height:toHeight+'px'}],{duration:280,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'});
    const content=matchedCount?$('projects'):$('empty');content.animate([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out'});
    await resize.finished;resize.cancel();
   }
  }catch(error){pendingOnly=previous;offset=previousOffset;select(previous);throw error;}
  finally{table.style.height='';table.style.overflow='';root.classList.remove('project-list-switching');}
 },'',{quiet:true});
}

$('all-projects').onclick=()=>changeListMode(false);
$('empty-action').onclick=()=>{if($('empty').dataset.kind==='complete')changeListMode(false);else $('clear').click();};
$('previous').onclick=()=>{if(busy || offset===0)return;offset=Math.max(0,offset-25);operation(refresh,'');};$('next').onclick=()=>{if(busy || offset+25>=matchedCount)return;offset+=25;operation(refresh,'');};
let historyDialog;
$('history').onclick=()=>{
 if(busy)return;
 if(!historyDialog){
  const content=node('div');content.dataset.liveId='events';content.id='project-live-events';content.className='project-live-history-content';content.setAttribute('aria-live','polite');
  historyDialog=window.sgcuProjectRecordEditor.editDialog('ประวัติการแก้ไขโครงการ',content);historyDialog.id='project-live-history-dialog';historyDialog.classList.add('project-live-history-dialog');
  historyDialog.querySelector('.modal-close').setAttribute('aria-label','ปิดประวัติ');historyDialog.addEventListener('close',()=>$('list-more').querySelector('summary').focus({preventScroll:true}));$('history-host').append(historyDialog);
 }
 const loading=node('p','กำลังโหลดประวัติ…');loading.className='project-history-loading';$('events').replaceChildren(loading);if(!historyDialog.open)historyDialog.openEditor();
 operation(async current=>{
  try{
   const result=await api('/history');if(current!==generation)return;$('events')?.replaceChildren();
   if(!result.audit.length){
    const empty=node('div');empty.className='project-live-empty project-history-empty';
    const symbol=node('span');symbol.className='project-empty-symbol';symbol.setAttribute('aria-hidden','true');
    symbol.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7"/><path d="M12 7v5l3 2"/></svg>';
    empty.append(symbol,node('h3','ยังไม่มีประวัติการแก้ไข'),node('p','เมื่อมีการดำเนินการกับโครงการ ประวัติจะแสดงที่นี่'));$('events').append(empty);return;
   }
   const actions={commit:'แก้ยอดเงิน',status:'เปลี่ยนสถานะ','record-import':'นำเข้าโครงการใหม่','record-propose':'ส่งคำขอแก้ไข','record-save':'แก้ไขข้อมูล','record-approve':'อนุมัติการแก้ไข','record-reject':'ไม่อนุมัติการแก้ไข','followup-add':'บันทึกการติดตาม'};
   const caption=node('p',`${result.audit.length.toLocaleString('th-TH')} รายการ · เรียงจากล่าสุด`);caption.className='project-history-caption';$('events').append(caption);
   const list=node('ol');list.className='project-history-list';$('events').append(list);
   for(const event of result.audit.slice().sort((a,b)=>String(b.at||'').localeCompare(String(a.at||'')))){
    const row=node('li'),body=node('div'),heading=node('div'),code=node('span',event.code||'โครงการ'),action=node('h3',actions[event.action]||'ดำเนินการกับโครงการ');
    body.className='project-history-body';heading.className='project-history-heading';code.className='project-history-code';heading.append(code,action);body.append(heading);
    const actor=node('p',event.actorName||'ไม่ระบุผู้ดำเนินการ');actor.className='project-history-actor';body.append(actor);
    const note=event.reason||event.followup?.note;if(note){const reason=node('p',note);reason.className='project-history-reason';body.append(reason);}
    const time=node('time');time.className='project-history-time';
    if(event.at&&Number.isFinite(Date.parse(event.at))){const date=new Date(event.at);time.dateTime=date.toISOString();time.append(node('span',date.toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric'})),node('span',date.toLocaleTimeString('th-TH',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'})+' น.'));}else time.textContent='ไม่ระบุเวลา';
    row.append(body,time);list.append(row);
   }
  }catch(error){if(current!==generation)return;const retry=node('button','ลองอีกครั้ง');retry.type='button';retry.className='btn-ghost';retry.onclick=()=>$('history').click();$('events').replaceChildren(node('p',error.message),retry);}
 },'',{quiet:true});
};
$('backup').onclick=()=>operation(async current=>{const result=await api('/backup');if(current!==generation)return;const url=URL.createObjectURL(new Blob([JSON.stringify(result)],{type:'application/json'})),link=node('a');link.href=url;link.download='sgcu-year2568-live-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});

$('access-load').onclick=()=>operation(async current=>{const result=await api('/access');if(current!==generation)return;$('access-active').value=String(result.active);$('access-state').textContent=result.active?'เหรัญญิกเปิดใช้งานอยู่':'สิทธิ์เหรัญญิกถูกระงับ';});
$('access-form').onsubmit=e=>{e.preventDefault();if(!confirm('ยืนยันเปลี่ยนสิทธิ์เหรัญญิกปี 2568?'))return;operation(async()=>{await api('/access',{active:$('access-active').value==='true',reason:$('access-reason').value});$('access-state').textContent='บันทึกการเปลี่ยนสิทธิ์แล้ว';});};
$('restore-form').onsubmit=e=>{e.preventDefault();operation(async()=>{
 const file=$('restore-file').files[0];if(!file || file.size>8*1024*1024)throw Error('เลือกไฟล์สำรองไม่เกิน 8 MiB');
 const bundle=JSON.parse(await file.text());if(!['SGCU-live-backup','SGCU-record-backup'].includes(bundle.format))throw Error('ต้องเป็นไฟล์สำรองข้อมูลใช้งานจริง');
 if(!confirm(`กู้คืนชุดสำรองวันที่ ${bundle.payload?.createdAt || 'ไม่ระบุ'}? ระบบจะเก็บสำรองปัจจุบันก่อน แล้วสลับไปชุดกู้คืนใหม่`))return;
 await api('/restore',{bundle,reason:$('restore-reason').value,expectedDatasetId:datasetId});await refresh();
});};
window.addEventListener('sgcu:page-active',event=>{if(event.detail?.page==='project-live-staff'){if(!window.sgcuProjectHub || (window.sgcuProjectHub.canUseProjects() && window.sgcuProjectHub.selected==='projects'))operation(refresh,'');}else closeModal(true,{restore:false});});
let currentUid=window.sgcuAuth?.auth?.currentUser?.uid || null;
window.sgcuAuth?.onAuthStateChanged(window.sgcuAuth.auth,user=>{if((user?.uid||null)!==currentUid){currentUid=user?.uid||null;generation++;importController?.setContext(null);$('list-skeleton').hidden=true;workFilter=null;closeModal(true,{keepURL:$('modal').hidden,restore:false});$('data').hidden=true;$('updated-meta').hidden=true;$('projects').replaceChildren();if(historyDialog?.open)historyDialog.close();$('events')?.replaceChildren();$('admin').hidden=true;if(root.classList.contains('active') && user && (!window.sgcuProjectHub || (window.sgcuProjectHub.canUseProjects() && window.sgcuProjectHub.selected==='projects')))operation(refresh,'');}});
window.addEventListener('sgcu:project-hub-tab',event=>{$('updated-meta').hidden=event.detail?.tab!=='projects'||$('data').hidden;if(event.detail?.tab==='projects' && window.sgcuProjectHub?.canUseProjects())operation(refresh,'');else if(event.detail?.tab==='documents')closeModal(true,{restore:false});});
if(root.classList.contains('active') && (!window.sgcuProjectHub || (window.sgcuProjectHub.canUseProjects() && window.sgcuProjectHub.selected==='projects')))operation(refresh,'');
})();
