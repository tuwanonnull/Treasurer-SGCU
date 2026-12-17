import {expectation,supports} from '/catalog.mjs';
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={catalog:null,connected:false,operationId:'booking-approve',actorId:'staff-external',scenarioId:'normal',layout:'grouped-v1',group:'all',filter:'all',search:'',job:null,results:[],poll:null,starting:false};
const methodNames={create:'สร้าง',update:'แก้ไข',delete:'ลบ',read:'อ่าน'};
async function api(path,body){const r=await fetch(path,{headers:body?{'Content-Type':'application/json','X-Permission-Lab':state.catalog?.csrf||''}:{},...(body?{method:'POST',body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok)throw Error(data.error||'ติดต่อระบบทดสอบไม่สำเร็จ');return data;}
function notice(message){$('notice').hidden=!message;$('notice').textContent=message||'';}
function currentOperation(){return state.catalog?.operations.find(o=>o.id===state.operationId);}
function currentActor(){return state.catalog?.actors.find(a=>a.id===state.actorId);}
function visibleOperations(){return state.catalog.operations.filter(o=>state.group==='all'||o.group===state.group);}
function selectionOperations(all=false){return (all?state.catalog.operations:visibleOperations()).filter(o=>supports(o,state.scenarioId)).map(o=>o.id);}
function busy(){return state.starting||state.job?.state==='running';}
function updateControls(){
 const c=state.catalog,disabled=!c||!state.connected||busy();
 for(const id of ['runOne','runActors','runAll','group','actor','scenario','layout'])$(id).disabled=disabled;
 $('runGroup').disabled=disabled||!selectionOperations().length;
 $('export').disabled=!state.results.length;
 $('cancel').hidden=!busy();
 if(c){$('runAll').innerHTML=`รันทุกกรณี (${selectionOperations(true).length*c.actors.length}) <span>↗</span>`;$('runActors').textContent=`ทดสอบทุกบัญชี (${c.actors.length})`;$('runGroup').textContent=`รันทั้งหมวด (${selectionOperations().length*c.actors.length})`;}
 document.querySelectorAll('.operation').forEach(b=>b.disabled=disabled);
}
function renderOperations(){
 const list=visibleOperations();$('opCount').textContent=list.length;
 $('operations').innerHTML=list.map(o=>`<button class="operation ${o.id===state.operationId?'active':''}" data-operation="${o.id}" aria-pressed="${o.id===state.operationId}"><span class="operation-title">${esc(o.label)}</span><span class="method">${methodNames[o.method]}</span><span class="operation-arrow">›</span></button>`).join('');
 updateControls();
}
function renderConfiguration(){
 const op=currentOperation(),actor=currentActor();if(!op||!actor)return;
 if(!supports(op,state.scenarioId))state.scenarioId='normal';
 $('scenario').innerHTML=state.catalog.scenarios.map(s=>`<option value="${s.id}" ${supports(op,s.id)?'':'disabled'}>${esc(s.label)}${supports(op,s.id)?'':' · ไม่ใช้กับงานนี้'}</option>`).join('');$('scenario').value=state.scenarioId;
 const expected=expectation(op,actor,state.scenarioId);
 $('actorRole').textContent=actor.roleLabel;$('actorEmail').textContent=actor.emailLabel+' · บัญชีจำลอง';$('actorState').textContent=actor.stateLabel;$('actorState').classList.toggle('warning',actor.state!=='active');$('avatar').textContent=({staff:'S',head:'H',admin:'A',member:'M',guest:'—'})[actor.role];
 $('expectedTitle').textContent=expected.allowed?'ควรอนุญาต':'ควรปฏิเสธ';$('expectedReason').textContent=expected.reason;$('expectedIcon').textContent=expected.allowed?'✓':'⊘';$('expectedIcon').classList.toggle('deny',!expected.allowed);
 $('operationName').textContent=op.label;$('transition').textContent=op.transition==='—'?methodNames[op.method]:op.transition;
 $('scenarioDescription').textContent=state.catalog.scenarios.find(s=>s.id===state.scenarioId).description;
 updateControls();
}
function renderProgress(){
 const job=state.job,total=job?.total||0,done=state.results.length;
 const counts={pass:0,fail:0,error:0};state.results.forEach(r=>counts[r.status]++);
 $('doneCount').innerHTML=`${done}<small> / ${total}</small>`;$('passCount').textContent=counts.pass;$('failCount').textContent=counts.fail;$('errorCount').textContent=counts.error;
 $('progress').max=total||1;$('progress').value=done;
 $('jobStatus').textContent=!job?'ยังไม่ได้เริ่มทดสอบ':job.state==='running'?`กำลังทดสอบ ${done} / ${total} กรณี — ${job.layout}`:job.state==='cancelled'?`หยุดแล้ว · ทดสอบไป ${done} จาก ${total} กรณี`:job.state==='error'?`ระบบทดสอบหยุดเพราะเกิดข้อขัดข้อง · ${done} จาก ${total} กรณี`:`เสร็จแล้ว ${done} กรณี · ${state.catalog.scenarios.find(s=>s.id===job.scenarioId)?.label} · ${job.layout} · ไม่ตรงตามคาด ${counts.fail} · ขัดข้อง ${counts.error}`;
 updateControls();
}
function renderResults(){
 const filtered=state.results.filter(r=>(state.filter==='all'||r.status===state.filter)&&[r.operation,r.actor,r.scenario].join(' ').toLowerCase().includes(state.search.toLowerCase()));
 $('empty').hidden=!!state.job;$('noMatches').hidden=!state.job||!!filtered.length;
 $('noMatches').textContent=busy()&&!state.results.length?'กำลังเตรียมข้อมูลจำลองและเรียก Emulator…':'ไม่พบผลที่ตรงกับตัวกรอง';$('resultTable').hidden=!filtered.length;
 $('resultRows').innerHTML=filtered.map(r=>`<tr><td><div class="result-operation">${esc(r.operation)}</div><div class="result-actor">${esc(r.actor)}</div><div class="result-scenario">${esc(r.scenario||state.catalog.scenarios.find(s=>s.id===r.scenarioId)?.label)} · ${esc(r.layout)}</div></td><td>${r.expected?`<span class="pill ${r.expected.allowed?'allow':'deny'}">${r.expected.allowed?'อนุญาต':'ปฏิเสธ'}</span>`:'—'}</td><td><span class="pill ${r.actual?.allowed?'allow':r.actual?.denied?'deny':'error'}">${esc(r.actual?.outcome||'ขัดข้อง')}</span><span class="http">${esc(r.actual?.httpStatus||'')}</span></td><td><span class="pill ${r.status}">${r.status==='pass'?'✓ ผ่าน':r.status==='fail'?'× ไม่ผ่าน':'! ขัดข้อง'}</span></td><td><button class="row-detail" data-result="${r.id}" aria-label="รายละเอียด ${esc(r.operation)} ${esc(r.actor)}">ดูผล →</button></td></tr>`).join('');
 renderProgress();
}
function detail(result){
 $('detailTitle').textContent=result.operation;
 const body=$('detailBody');body.replaceChildren();
 const summary=document.createElement('p');summary.className='detail-summary';summary.textContent=`${result.actor} · ${result.scenario||state.catalog.scenarios.find(s=>s.id===result.scenarioId)?.label} · ${result.layout} · ${result.durationMs??'—'} ms`;body.append(summary);
 const banner=document.createElement('div');banner.className='detail-verification';banner.innerHTML=`<span class="pill ${result.status}">${result.status==='pass'?'✓ ผลตรงตามที่คาด':result.status==='fail'?'× ผลไม่ตรงตามที่คาด':'! ระบบทดสอบขัดข้อง'}</span>${result.expected?`<span class="pill ${result.expected.allowed?'allow':'deny'}">คาดว่า${result.expected.allowed?'อนุญาต':'ปฏิเสธ'}</span>`:''}<span class="pill ${result.actual?.allowed?'allow':'deny'}">จริง: ${esc(result.actual?.outcome)} ${esc(result.actual?.httpStatus||'')}</span>`;body.append(banner);
 if(result.expected){const reason=document.createElement('p');reason.className='detail-summary';reason.textContent=result.expected.reason;body.append(reason);}
 if(result.actual?.denied&&result.status==='pass'){const note=document.createElement('p');note.className='detail-warning';note.textContent='การปฏิเสธในกรณีนี้เป็นผลที่ถูกต้อง ไม่ใช่ความผิดพลาดของระบบ';body.append(note);}
 for(const [title,value] of [['การตรวจข้อมูลและประวัติ',result.verification],['เส้นทางที่ทดสอบ',{project:result.details?.project,recordPath:result.details?.recordPath,auditPath:result.details?.auditPath}],['บัญชีที่จำลอง',{uid:result.details?.simulatedUid,email:result.details?.simulatedEmail}],['ข้อมูลก่อนดำเนินการ',result.details?.before],['ข้อมูลที่ส่ง',result.details?.requested],['ข้อมูลหลังดำเนินการ',result.details?.after],['ประวัติที่บันทึก',result.details?.audit],['ข้อผิดพลาดจาก Emulator',result.details?.error]]){
  if(value===undefined)continue;const section=document.createElement('section');section.className='detail-section';const h=document.createElement('h3');h.textContent=title;const pre=document.createElement('pre');pre.textContent=JSON.stringify(value,null,2);section.append(h,pre);body.append(section);
 }
 $('detail').showModal();
}
async function poll(){
 if(!state.job)return;
 try{const response=await api('/api/jobs/'+state.job.id+'?after='+state.results.length);state.results.push(...response.results);state.job=response;state.connected=true;renderResults();if(response.state==='running')state.poll=setTimeout(poll,450);}
 catch(error){notice(error.message+' — กดรีเฟรชหน้าเพื่อเชื่อมต่อผลล่าสุดอีกครั้ง');state.connected=false;$('connection').textContent='การเชื่อมต่อขาดหาย';$('connectionDot').classList.remove('online');updateControls();}
}
async function run(operationIds,actorIds){
 if(busy()||!state.connected)return;notice('');state.starting=true;$('jobStatus').textContent='กำลังเริ่มชุดทดสอบใหม่…';updateControls();
 const controls=['runOne','runActors','runAll','runGroup'];controls.forEach(id=>$(id).disabled=true);
 try{
  const job=await api('/api/jobs',{operationIds,actorIds,scenarioId:state.scenarioId,layout:state.layout});
  clearTimeout(state.poll);state.starting=false;$('cancel').disabled=false;state.job=job;state.results=[];state.filter='all';state.search='';$('search').value='';document.querySelectorAll('[data-filter]').forEach(b=>{b.classList.toggle('active',b.dataset.filter==='all');b.setAttribute('aria-pressed',b.dataset.filter==='all');});renderResults();void poll();
 }catch(error){state.starting=false;notice(error.message);renderProgress();}
}
$('operations').addEventListener('click',event=>{const b=event.target.closest('[data-operation]');if(!b||busy())return;state.operationId=b.dataset.operation;renderOperations();renderConfiguration();});
$('group').addEventListener('change',()=>{state.group=$('group').value;const list=visibleOperations();if(!list.some(o=>o.id===state.operationId))state.operationId=list[0].id;renderOperations();renderConfiguration();});
$('actor').addEventListener('change',()=>{state.actorId=$('actor').value;renderConfiguration();});
$('scenario').addEventListener('change',()=>{state.scenarioId=$('scenario').value;renderConfiguration();});
$('layout').addEventListener('change',()=>{state.layout=$('layout').value;renderConfiguration();});
$('runOne').addEventListener('click',()=>run([state.operationId],[state.actorId]));
$('runActors').addEventListener('click',()=>run([state.operationId],state.catalog.actors.map(a=>a.id)));
$('runAll').addEventListener('click',()=>run(selectionOperations(true),state.catalog.actors.map(a=>a.id)));
$('runGroup').addEventListener('click',()=>run(selectionOperations(),state.catalog.actors.map(a=>a.id)));
$('cancel').addEventListener('click',async()=>{try{await api('/api/jobs/'+state.job.id+'/cancel',{});$('cancel').disabled=true;$('jobStatus').textContent='กำลังหยุดหลังกรณีปัจจุบัน…';}catch(error){notice(error.message);}});
$('search').addEventListener('input',()=>{state.search=$('search').value;renderResults();});
for(const b of document.querySelectorAll('[data-filter]'))b.addEventListener('click',()=>{state.filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(t=>{t.classList.toggle('active',t===b);t.setAttribute('aria-pressed',t===b);});renderResults();});
$('resultRows').addEventListener('click',event=>{const b=event.target.closest('[data-result]');if(b)detail(state.results.find(r=>r.id===b.dataset.result));});
$('closeDetail').addEventListener('click',()=>$('detail').close());$('detail').addEventListener('click',event=>{if(event.target===$('detail')){const r=$('detail').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('detail').close();}});
$('export').addEventListener('click',()=>{
 const output={format:'sgcu-permission-lab-v1',exportedAt:new Date().toISOString(),project:state.catalog.project,rules:state.job.rules,job:{...state.job,results:undefined},results:state.results};
 const url=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`permission-lab-${state.job.id}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
async function init(){
 try{
  const c=await api('/api/catalog');state.catalog=c;state.connected=c.connected;
  $('connection').textContent=c.connected?'Emulator เชื่อมต่อแล้ว':'Emulator ไม่พร้อม';$('connectionDot').classList.toggle('online',c.connected);
  $('rulesLabel').textContent=c.rules.label;$('rulesMeta').textContent=`${c.project} · SHA ${c.rules.sha256.slice(0,12)} · ${new Date(c.rules.builtAt).toLocaleString('th-TH')}`;
  $('group').innerHTML='<option value="all">ทุกหมวดงาน</option>'+c.groups.map(g=>`<option value="${g.id}">${esc(g.label)}</option>`).join('');
  $('actor').innerHTML=c.actors.map(a=>`<option value="${a.id}">${esc(a.label)}</option>`).join('');$('actor').value=state.actorId;
  $('coverage').textContent=`${c.operations.length} การดำเนินการ · ${c.actors.length} บัญชีจำลอง · ${c.scenarios.length} สถานการณ์`;
  renderOperations();renderConfiguration();renderResults();
  if(!c.connected)notice('Emulator ยังไม่พร้อม กรุณาเริ่มด้วย npm run preview:permissions แล้วรีเฟรชหน้า');
  const latest=c.activeJobId||c.recentJobs[0]?.id;if(latest){state.job={id:latest,state:'running',total:0};void poll();}
 }catch(error){notice('เปิดหน้าเทสไม่สำเร็จ: '+error.message);$('connection').textContent='เชื่อมต่อไม่ได้';}
}
void init();
