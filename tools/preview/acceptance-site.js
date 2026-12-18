import {setupAdminInvitations} from '/invite.js';
import {setupSystemAdminAccess} from '/bridge.mjs';
const $=id=>document.getElementById(id);
const accounts={primary:{uid:'primary',email:'primary@example.com'},backup:{uid:'backup',email:'backup@example.com'},head:{uid:'head',email:'head@example.com'}};
const audit=[];
function auditEvent(action, actor, email){audit.unshift({id:String(audit.length+1),action,actorEmail:accounts[actor]?.email||actor,targetEmail:email,at:new Date().toISOString()})}
let selected='primary',members=[accounts.primary],invitations=[],acceptedInvites=new Set(),offline=false;
const largeFixture=new URLSearchParams(location.search).get('previewData')==='large';
if(largeFixture){
 members=[accounts.primary,...Array.from({length:11},(_,i)=>({uid:'admin-'+(i+1),email:i===0?'financial.administration.long.account@example.com':`admin${String(i+1).padStart(2,'0')}@example.com`}))];
 invitations=Array.from({length:8},(_,i)=>({invitationId:'fixture-invite-'+i,email:i===0?accounts.backup.email:i===1?'invited.administrator.long.account@example.com':`invite${String(i+1).padStart(2,'0')}@example.com`}));
 const actions=['invite','acceptInvite','revoke','cancelInvite','grant'];
 for(let i=0;i<75;i++)audit.push({id:'fixture-audit-'+i,action:actions[i%actions.length],actorEmail:i%2?members[1].email:accounts.primary.email,targetEmail:`account${String(i+1).padStart(2,'0')}@example.com`,at:new Date(Date.now()-i*3600000).toISOString()});
}
const makeUser=id=>({...accounts[id],emailVerified:true,getIdToken:async()=>id});
const auth={currentUser:makeUser(selected),app:{options:{projectId:'demo-budget-meeting'}}};window.sgcuAuth={auth};
const listeners=new Map();let changeUser;
const push=(path,data)=>listeners.get(path)?.({exists:()=>data!==null,data:()=>data,metadata:{fromCache:offline}});
function emit(){const u=auth.currentUser;push('systemAccess/status',{initialized:true});push('systemAdminGrants/'+u.uid,{uid:u.uid,email:u.email,active:members.some(m=>m.uid===u.uid)});}
setupSystemAdminAccess({auth,db:{},doc:(_,...p)=>p.join('/'),onAuthStateChanged:(_,fn)=>{changeUser=fn;fn(auth.currentUser)},onSnapshot:(path,options,next)=>{listeners.set(path,next);return()=>listeners.delete(path)}});

const previewFetch=window.fetch.bind(window);
window.fetch=async (_url,options)=>{
 if(String(_url).endsWith('/academicYears'))return previewFetch('/preview-api/academic-years',options);
 const {action,email,invitationId,profile,cursor}=JSON.parse(options.body),actor=options.headers.Authorization.replace('Bearer ','');const response=(ok,data)=>({ok,json:async()=>data});
 if(offline)throw Error('ออฟไลน์: กรุณาเชื่อมต่อใหม่');
 if(['list','history'].includes(action))await new Promise(resolve=>setTimeout(resolve,600));
 const person=accounts[actor],pending=invitations.find(i=>i.email===person?.email);
 if(action==='invitation')return response(true,{status:pending?'pending':acceptedInvites.has(person?.email)?'accepted':'none',email:person?.email,invitationId:pending?.invitationId,invitedBy:'primary@example.com'});
 if(action==='acceptInvite'){
  if(!pending||pending.invitationId!==invitationId)return response(false,{error:'ไม่พบคำเชิญที่รอรับ'});
  if(!profile.firstName||!profile.lastName||!profile.nickname||!/^0\d{9}$/.test(profile.phone))return response(false,{error:'กรอกข้อมูลให้ครบ'});
  auditEvent(action,actor,person.email);members.push(person);invitations=invitations.filter(i=>i!==pending);acceptedInvites.add(person.email);emit();return response(true,{accepted:true});
 }
 if(!members.some(m=>m.uid===actor))return response(false,{error:'เฉพาะแอดมินระบบ'});
 if(action==='history'){const offset=cursor?audit.findIndex(e=>e.id===cursor)+1:0;const events=audit.slice(offset,offset+20);return response(true,{events,nextCursor:audit.length>offset+20?events.at(-1).id:null})}
 if(action==='invite'){if(members.length+invitations.length>=20)return response(false,{error:'รองรับแอดมินและคำเชิญรวมสูงสุด 20 บัญชี'});if(members.some(m=>m.email===email)||invitations.some(i=>i.email===email))return response(false,{error:'บัญชีนี้เป็นแอดมินหรือมีคำเชิญแล้ว'});invitations.push({email,invitationId:String(Date.now())});auditEvent(action,actor,email)}
 if(action==='cancelInvite'){invitations=invitations.filter(i=>i.invitationId!==invitationId);auditEvent(action,actor,email)}

 if(action==='revoke'){if(members.length===1)return response(false,{error:'ไม่สามารถถอนแอดมินคนสุดท้าย'});members=members.filter(m=>m.email!==email);auditEvent(action,actor,email)}
 emit();return response(true,{initialized:true,members:[...members],invitations:[...invitations]});
};

function chooseAccount(value){selected=value;auth.currentUser=makeUser(value);changeUser(auth.currentUser);emit();window.dispatchEvent(new CustomEvent('sgcu:system-admin-updated'));}
const inviteAuth={currentUser:null,app:auth.app};
setupAdminInvitations({auth:inviteAuth,mainAuth:auth,GoogleAuthProvider:class{setCustomParameters(){}},signInWithPopup:async()=>{inviteAuth.currentUser=makeUser(selected)},signOut:async()=>{inviteAuth.currentUser=null},updateCurrentUser:async(_,user)=>chooseAccount(user.uid),emulator:true});
emit();await import('/admin.js');
$('appLoader')?.remove();
const bar=$('previewSiteBar');document.body.prepend(bar);
document.querySelectorAll('.section-appear').forEach(el=>el.classList.add('section-visible'));
let mode='staff';
function closeMenus(){
 document.querySelectorAll('.nav-group-toggle').forEach(el=>el.setAttribute('aria-expanded','false'));
 document.querySelectorAll('.nav-group-menu').forEach(el=>{el.classList.remove('show');el.setAttribute('aria-hidden','true')});
 document.querySelectorAll('.nav-group').forEach(el=>el.classList.remove('is-open'));
 $('mobileMenu')?.classList.remove('show');$('mobileMenu')?.setAttribute('aria-hidden','true');$('hamburgerBtn')?.setAttribute('aria-expanded','false');document.body.classList.remove('mobile-menu-open');
}

// Annual workflows use the real UI and business logic with local fixture data.
const {setupAnnualWorkspace}=await import('/annual-workspace.js');
await setupAnnualWorkspace();
function renderMode(){
 const role=mode==='staff'?'staff':'general';
 document.querySelectorAll('[data-role-nav]').forEach(el=>el.style.display=el.dataset.roleNav===role?'':'none');
 document.querySelectorAll('[data-mobile-bottom-nav]').forEach(el=>el.style.display=el.dataset.mobileBottomNav===role?'contents':'none');
 document.querySelectorAll('.mobile-menu-group[data-mobile-nav]').forEach(el=>el.style.display=el.dataset.mobileNav===role?'':'none');
 document.querySelectorAll('.staff-mode-toggle').forEach(el=>{el.hidden=false;el.style.display='flex';el.dataset.mode=mode});
 document.querySelectorAll('[data-staff-mode]').forEach(el=>{el.classList.toggle('is-active',el.dataset.staffMode===mode);el.setAttribute('aria-pressed',String(el.dataset.staffMode===mode))});
}
function navigate(page){
 if(page==='academic-years-staff')page='project-live-staff';
 if(page==='system-admin-staff'&&!window.sgcuSystemAdminAccess.isAdmin())page='staff-approval';
 const target=[...document.querySelectorAll('.page-view')].find(el=>el.dataset.page===page);if(!target)return;
 closeMenus();document.querySelectorAll('.page-view').forEach(el=>el.classList.toggle('active',el===target));
 document.querySelectorAll('a[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
 history.replaceState(null,'','#'+page);window.scrollTo(0,0);
 window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page}}));
 $('previewSiteNotice').textContent=['project-live-staff'].includes(page)?'ทดลองตั้งผู้ลงนามรายปีด้วยข้อมูลจำลอง · หัวหน้าสตาฟจัดการปี 2569 · บัญชีสำรองดูอย่างเดียว':['system-admin-staff','login'].includes(page)?'ทดลองเชิญ รับคำเชิญ และถอนแอดมินด้วยข้อมูลจำลอง':'หน้านี้แสดงโครงหน้าเว็บจริงเพื่อดูการจัดวาง ยังไม่ได้เชื่อมข้อมูลหรือการบันทึกของบริการนี้';
}
document.querySelectorAll('a[data-page]').forEach(el=>el.onclick=e=>{e.preventDefault();navigate(el.dataset.page)});
document.querySelectorAll('[data-staff-mode]').forEach(el=>el.onclick=()=>{mode=el.dataset.staffMode;renderMode();navigate(mode==='staff'?'staff-approval':'home')});
document.querySelectorAll('.nav-group-toggle').forEach(el=>el.onclick=()=>{const menu=el.parentElement.querySelector('.nav-group-menu'),open=!menu.classList.contains('show');closeMenus();menu.classList.toggle('show',open);menu.setAttribute('aria-hidden',String(!open));el.setAttribute('aria-expanded',String(open));el.parentElement.classList.toggle('is-open',open)});
$('hamburgerBtn').onclick=()=>{const open=!$('mobileMenu').classList.contains('show');closeMenus();$('mobileMenu').classList.toggle('show',open);$('mobileMenu').setAttribute('aria-hidden',String(!open));$('hamburgerBtn').setAttribute('aria-expanded',String(open));document.body.classList.toggle('mobile-menu-open',open)};
document.addEventListener('click',e=>{if(!e.target.closest('.nav-group,#mobileMenu,#hamburgerBtn'))closeMenus()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus()});
window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)));
function staffTab(positions){
 $('staffApprovalMainPanel').hidden=positions;$('staffPositionSettingsView').hidden=!positions;
 for(const [id,active] of [['staffManagementPeopleTab',!positions],['staffManagementPositionTab',positions]]){$(id).classList.toggle('is-active',active);$(id).setAttribute('aria-selected',String(active))}
}
$('staffManagementPeopleTab').onclick=()=>staffTab(false);$('staffManagementPositionTab').onclick=()=>staffTab(true);staffTab(false);
// Missing years are supplied per request in the review dialog.
$('staffManagementAcademicYear')?.closest('.staff-management-year-context')?.remove();
for(const [id,title,description] of [
 ['staffApprovalPendingBody','ไม่มีคำขอที่รออนุมัติ','เมื่อมีคำขอสมัครสตาฟใหม่ รายการจะแสดงที่นี่'],
 ['staffApprovalHistoryBody','ยังไม่มีสตาฟที่ได้รับอนุมัติ','เมื่ออนุมัติคำขอแล้ว รายชื่อสตาฟจะแสดงที่นี่']
]) {
 const row=document.createElement('tr'),cell=document.createElement('td'),empty=document.createElement('div');
 cell.colSpan=4;cell.className='list-empty-cell';empty.className='list-empty-state';
 const icon=$('systemAdminMembersEmpty').querySelector('.list-empty-state-icon').cloneNode(true),heading=document.createElement('strong'),text=document.createElement('p');
 heading.textContent=title;text.textContent=description;empty.append(icon,heading,text);cell.append(empty);row.append(cell);$(id).replaceChildren(row);
}
$('previewIdentity').onchange=e=>{chooseAccount(e.target.value);$('userInfo').textContent=auth.currentUser.email};
$('previewReset').onclick=()=>{if(confirm('เริ่มข้อมูลจำลองแอดมินใหม่?'))location.href=location.pathname+'#system-admin-staff'};
$('userInfo').textContent=auth.currentUser.email;
$('themePreference').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark'};
// Other services remain layout previews. Their production scripts and APIs are not loaded.
const supported='#systemAdminPanel,#adminInvitePanel,[data-project-hub-navigation],.document-signer-settings-panel';
document.querySelectorAll('.page-view form').forEach(form=>{if(!form.closest(supported))form.addEventListener('submit',e=>{e.preventDefault();$('previewSiteNotice').textContent='ส่วนนี้ใช้ดูการจัดวาง ยังไม่มีการบันทึกในหน้าทดสอบทั้งเว็บ'})});
document.querySelectorAll('.page-view button').forEach(button=>{if(!button.closest(supported)&&!button.onclick&&!button.matches('#adminInviteOpen,[data-staff-mode],#themePreference'))button.addEventListener('click',()=>{$('previewSiteNotice').textContent='ส่วนนี้ยังเป็นตัวอย่างการจัดวาง ใช้ชุดทดสอบ 5 หมวดเพื่อทดสอบโฟลที่เกี่ยวข้อง'})});
window.dispatchEvent(new CustomEvent('sgcu:auth-state',{detail:{isAuthenticated:Boolean(auth.currentUser)}}));
initDirectoryMobileActionBar();
renderMode();navigate(location.hash.slice(1)||'system-admin-staff');

for(const [id,current] of [['staffApprovalShowPendingBtn',false],['staffApprovalShowHistoryBtn',true]])$(id).onclick=()=>{
 $('staffApprovalPendingContent').style.display=current?'none':'';
 $('staffApprovalHistoryContent').style.display=current?'':'none';
 $('staffApprovalPanelTitle').textContent=current?'สตาฟปัจจุบัน':'คำขอที่รออนุมัติ';
 for(const [button,on] of [['staffApprovalShowPendingBtn',!current],['staffApprovalShowHistoryBtn',current]]){$(button).setAttribute('aria-selected',String(on));$(button).classList.toggle('is-active',on)}
};

function syncAdminNavigation(){const allowed=window.sgcuSystemAdminAccess.isAdmin();document.querySelectorAll('a[data-page="system-admin-staff"]').forEach(el=>el.hidden=!allowed);if(!allowed&&location.hash==='#system-admin-staff')navigate('staff-approval');}
window.addEventListener('sgcu:system-admin-updated',syncAdminNavigation);syncAdminNavigation();

// Explicit login-layout states; Google authentication remains simulated.
const loginStateLabel=document.createElement('label');
loginStateLabel.textContent='หน้าบัญชี ';
const loginStateSelect=document.createElement('select');loginStateSelect.id='previewLoginState';
for(const [value,text] of [['signed-out','ก่อนเข้าสู่ระบบ'],['signed-in','หลังเข้าสู่ระบบ']]){
 const option=document.createElement('option');option.value=value;option.textContent=text;loginStateSelect.append(option);
}
loginStateLabel.append(loginStateSelect);$('previewSiteNotice').before(loginStateLabel);
function renderLoginState(){
 const signedIn=loginStateSelect.value==='signed-in';
 document.querySelector('.login-hero').classList.toggle('is-authenticated',signedIn);
 $('loginHeroContent').hidden=signedIn;$('loginProfileCard').hidden=!signedIn;
 $('loginPageGoogleBtn').style.display=signedIn?'none':'inline-block';
 $('loginPageLogoutBtn').style.display=signedIn?'inline-block':'none';
 for(const id of ['loginHelpApplyBtn','budgetRepresentativeApplyBtn'])$(id).hidden=!signedIn;
 $('authAccessSelfService').hidden=signedIn;
 $('loginPageStatus').textContent=signedIn?'สวัสดี, บัญชีตัวอย่าง':'';
 $('loginAccountEmail').hidden=!signedIn;$('loginAccountEmail').textContent=signedIn?accounts[selected].email:'';
 $('loginProfileStatus').textContent='ข้อมูลตัวอย่างสำหรับตรวจการจัดวาง ยังไม่บันทึกข้อมูลโปรไฟล์';
 $('loginProfileCard').querySelectorAll('input,select,button').forEach(el=>el.disabled=true);
}
loginStateSelect.onchange=()=>{renderLoginState();navigate('login');$('previewSiteNotice').textContent='ตัวอย่างการแสดงผล '+(loginStateSelect.value==='signed-in'?'หลัง':'ก่อน')+'เข้าสู่ระบบ · ปุ่มสมัครและขอสิทธิ์ยังเป็นตัวอย่างการจัดวาง · รับคำเชิญแอดมินทดสอบได้ด้วยข้อมูลจำลอง';};
window.addEventListener('sgcu:system-admin-updated',renderLoginState);
renderLoginState();

const inviteScenarioButton=document.createElement('button');
inviteScenarioButton.id='previewInviteScenario';
inviteScenarioButton.type='button';
inviteScenarioButton.textContent='ทดลองรับคำเชิญแอดมิน';
$('previewSiteNotice').before(inviteScenarioButton);
inviteScenarioButton.onclick=()=>{
 if(members.some(member=>member.uid==='backup')){
  $('previewSiteNotice').textContent='บัญชีสำรองรับตำแหน่งแล้ว กด “เริ่มจำลองแอดมินใหม่” หากต้องการทดสอบตั้งแต่ต้น';
  return;
 }
 if(!invitations.some(invite=>invite.email===accounts.backup.email)){
  invitations.push({email:accounts.backup.email,invitationId:'preview-backup-'+Date.now()});
  auditEvent('invite','primary',accounts.backup.email);
 }
 $('previewIdentity').value='backup';chooseAccount('backup');$('userInfo').textContent=auth.currentUser.email;
 navigate('login');
 $('previewSiteNotice').textContent='เตรียมคำเชิญจำลองให้ backup@example.com แล้ว กดยืนยันบัญชี กรอกข้อมูล และรับตำแหน่งได้เลย';
 $('adminInviteOpen').click();
};

const largeDataButton=document.createElement('button');
largeDataButton.id='previewLargeData';largeDataButton.type='button';largeDataButton.textContent='เริ่มชุดข้อมูลเยอะ';
$('previewSiteNotice').before(largeDataButton);
largeDataButton.onclick=()=>{location.href='/?previewData=large#system-admin-staff';};
if(largeFixture)$('previewSiteNotice').textContent='ชุดข้อมูลจำลอง: ผู้ดูแล 12 คน · คำเชิญ 8 รายการ · ประวัติ 75 รายการ — ลองสลับแท็บ ยกเลิกคำเชิญ ถอนตำแหน่ง และโหลดประวัติเพิ่ม';

// Annual-staff layout fixtures are isolated from production and reset on reload.
const staffFixtureButton=document.createElement('button');
staffFixtureButton.id='previewStaffData';staffFixtureButton.type='button';staffFixtureButton.textContent='ทดลองข้อมูลสตาฟ';
$('previewSiteNotice').before(staffFixtureButton);
staffFixtureButton.onclick=()=>{location.href='/?previewStaff=1#staff-approval'};
let staffSimulation=null;
if(new URLSearchParams(location.search).get('previewStaff')==='1'){
 const oldActionHeader=$('staffApprovalPendingTable').querySelector('thead th:last-child');if(oldActionHeader?.textContent.trim()==='จัดการคำขอ')oldActionHeader.remove();
 $('staffApprovalPendingBody').querySelectorAll('[colspan]').forEach(cell=>cell.colSpan=4);
 const names=['กานต์ ธรรมรักษ์','ณัฐชา พัฒนกิจ','ธนภัทร วัฒนานนท์','พิมพ์ชนก สุขสวัสดิ์','ศุภกร จิตอาสา','อริสรา รัตนกุล'];
 const roles=[['ฝ่ายเหรัญญิก','ผู้ช่วยเหรัญญิก'],['ฝ่ายกิจการนิสิต','สตาฟกิจกรรม'],['ฝ่ายประชาสัมพันธ์','สตาฟสื่อสารองค์กร']];
 const records=Array.from({length:26},(_,i)=>({id:i,name:names[i%names.length]+(i>=6?' (ตัวอย่าง '+(i+1)+')':''),email:i===3?'long.staff.application.address.for.layout@example.com':`staff${String(i+1).padStart(2,'0')}@example.com`,division:roles[i%3][0],position:roles[i%3][1],year:i<2?'':i%4===0?'2568':'2569',pending:i<10,at:new Date(Date.UTC(2026,11,8-i,3,30)),code:`SGCU${i%4===0?'68':'69'}.0${i%3+1}.${String(i+1).padStart(3,'0')}`}));
 records.forEach((item,index)=>{item.profile={nick:['กานต์','ชา','ภัทร','พิม','กร','ริสา'][index%6],studentId:'66'+String(100000+index)+'24',faculty:['คณะพาณิชยศาสตร์และการบัญชี','คณะรัฐศาสตร์','คณะนิเทศศาสตร์'][index%3],studyYear:'3'}});
 for(const [id,values] of [['staffApprovalDivisionFilter',roles.map(r=>r[0])],['staffApprovalPositionFilter',roles.map(r=>r[1])]])for(const value of values){const option=document.createElement('option');option.value=option.textContent=value;$(id).append(option)}
 const emptyRows={pending:$('staffApprovalPendingBody').firstElementChild.cloneNode(true),current:$('staffApprovalHistoryBody').firstElementChild.cloneNode(true)};
 const notice='ทดลองได้ในหน้านี้: กดที่รายการ → ตรวจปี → อนุมัติ / ปฏิเสธ / ถอนตำแหน่ง · เปลี่ยนเฉพาะข้อมูลจำลอง รีโหลดหน้าเพื่อเริ่มใหม่';
 records[11].email=records[10].email;records[11].name=records[10].name;records[11].profile={...records[10].profile};records[11].year='2568';records[11].code='SGCU68.03.012';
 if(new URLSearchParams(location.search).get('previewStaffMany')==='1'){for(let index=0;index<8;index++){const base=records[10];records.push({...base,id:100+index,position:roles[index%3][1],division:roles[index%3][0],year:String(2567+index%3),pending:index<3,code:'SGCU'+(67+index%3)+'.01.'+String(100+index),at:new Date(Date.UTC(2026,11,9-index))})}}
 function showNotice(){if(location.hash==='#staff-approval')$('previewSiteNotice').textContent=notice}
 window.addEventListener('sgcu:page-active',showNotice);showNotice();
 const detail=document.createElement('dialog');detail.id='previewStaffDetail';detail.className='preview-staff-detail';detail.setAttribute('aria-labelledby','previewStaffDetailTitle');
 const heading=document.createElement('h2');heading.id='previewStaffDetailTitle';heading.className='modal-title';heading.textContent='รายละเอียดสตาฟตัวอย่าง';
 const content=document.createElement('div');content.className='preview-staff-review-content';
 const close=document.createElement('button');close.type='button';close.className='preview-staff-close';close.textContent='×';close.setAttribute('aria-label','ปิดรายละเอียดคำขอ');close.onclick=()=>detail.close();detail.addEventListener('click',event=>{if(event.target===detail){const rect=detail.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)detail.close()}});detail.append(heading,content,close);document.body.append(detail);
 const result=document.createElement('p');result.id='previewStaffResult';result.setAttribute('role','status');result.className='section-text-sm';$('staffApprovalMainPanel').prepend(result);
 const actions=document.createElement('div');actions.className='preview-staff-actions';detail.insertBefore(actions,close);
 const yearLabel=document.createElement('label');yearLabel.htmlFor='previewStaffYear';yearLabel.textContent='ปีการศึกษาของคำขอนี้';
 const year=document.createElement('input');year.id='previewStaffYear';year.type='number';year.min='2500';year.max='2599';year.inputMode='numeric';year.className='login-input';
 const reasonLabel=document.createElement('label');reasonLabel.htmlFor='previewStaffReason';reasonLabel.textContent='เหตุผลที่ปฏิเสธ';
 const reason=document.createElement('textarea');reason.id='previewStaffReason';reason.maxLength=500;reason.className='login-input';
 const positionLabel=document.createElement('label');positionLabel.htmlFor='previewStaffPosition';positionLabel.textContent='ตำแหน่งที่จะอนุมัติ';
 const positionInput=document.createElement('input');positionInput.id='previewStaffPosition';positionInput.className='login-input';positionInput.setAttribute('list','staffPositionOptionsList');
 const feedback=document.createElement('p');feedback.id='previewStaffFeedback';feedback.setAttribute('role','status');
 for(const el of [yearLabel,year,reasonLabel,reason,feedback])detail.insertBefore(el,actions);
 const canManage=item=>selected==='primary'||(selected==='head'&&item.year==='2569');
 function actionButton(id,label,fn,primary=false){const button=document.createElement('button');button.id=id;button.type='button';button.textContent=label;button.className=primary?'btn-primary':'btn-ghost';button.onclick=fn;actions.append(button);return button}
 let detailActor='';
 function openStaff(item){
  const previousList=content.querySelector('.representative-roster-list');const scrollLeft=previousList?.scrollLeft||0,scrollTop=previousList?.scrollTop||0;const restoreFocus=previousList?.contains(document.activeElement);
  detailActor=selected;const actor=selected;heading.textContent=item.pending?'ตรวจคำขอสตาฟ':'รายละเอียดผู้ปฏิบัติงาน';
  detail.querySelector('.preview-staff-status-footer')?.remove();
  content.replaceChildren();
  const identity=document.createElement('div');identity.className='preview-review-identity';
  const identityText=document.createElement('div'),name=document.createElement('strong'),email=document.createElement('span'),badge=document.createElement('span');
  name.textContent=item.name;email.textContent=item.email;identityText.append(name,email);badge.className='badge representative-status-badge '+(item.pending?'badge-pending':'badge-approved');badge.textContent=item.pending?'รออนุมัติ':'อนุมัติแล้ว';identity.append(identityText);content.append(identity);
  const accountItems=records.filter(r=>!r.removed&&r.email===item.email).sort((a,b)=>Number(b.pending)-Number(a.pending)||String(b.year).localeCompare(String(a.year))||b.at-a.at);
  const workspace=document.createElement('div');workspace.className='preview-staff-workspace representative-workspace';
  const roster=document.createElement('aside');roster.className='representative-roster';roster.setAttribute('aria-label','คำขอและตำแหน่งของบัญชีนี้');
  const rosterHeading=document.createElement('div');rosterHeading.className='representative-roster-heading';rosterHeading.textContent='คำขอและตำแหน่ง';const total=document.createElement('span');total.textContent=accountItems.length+' รายการ';rosterHeading.append(total);
  const list=document.createElement('div');list.className='representative-roster-list';
  for(const entry of accountItems){const button=document.createElement('button');button.type='button';button.className='representative-person';button.dataset.assignmentId=entry.id;button.setAttribute('aria-pressed',String(entry.id===item.id));
   const title=document.createElement('span');title.className='representative-person-name';title.textContent=entry.position;
   const meta=document.createElement('span');meta.className='representative-person-role';meta.textContent='ปี '+(entry.year||'ยังไม่ระบุ');
   const status=document.createElement('span');status.className='badge representative-status-badge '+(entry.pending?'badge-pending':'badge-approved');status.textContent=entry.pending?'รออนุมัติ':'อนุมัติแล้ว';const metaRow=document.createElement('span');metaRow.className='preview-staff-record-meta';metaRow.append(meta,status);button.append(title,metaRow);button.onclick=()=>openStaff(entry);list.append(button);
  }
  const scope=document.createElement('p');scope.className='representative-missing';scope.textContent='การดำเนินการมีผลเฉพาะรายการที่เลือก';roster.append(rosterHeading,list,scope);
  const pane=document.createElement('section');pane.className='preview-staff-selected representative-profile';pane.setAttribute('aria-label','รายละเอียดรายการที่เลือก');
  const selectedHeading=document.createElement('div');selectedHeading.className='representative-profile-header';const selectedText=document.createElement('div'),eyebrow=document.createElement('div'),positionHeading=document.createElement('h3'),yearText=document.createElement('p');
  eyebrow.className='representative-eyebrow';eyebrow.textContent=item.pending?'คำขอที่เลือก':'ตำแหน่งที่เลือก';positionHeading.textContent=item.position;yearText.textContent='ปีการศึกษา '+(item.year||'ยังไม่ระบุ');selectedText.append(eyebrow,positionHeading,yearText);selectedHeading.append(selectedText);pane.append(selectedHeading);
  workspace.append(roster,pane);content.append(workspace);
  const profile=item.profile||{nick:'ยังไม่ระบุ',studentId:'ยังไม่ระบุ',faculty:'ยังไม่ระบุ',studyYear:'ยังไม่ระบุ'};
  for(const [title,fields] of [
   ['ข้อมูลผู้สมัคร',[['ชื่อเล่น',profile.nick],['รหัสนิสิต',formatStudentId(profile.studentId)],['คณะ',profile.faculty],['ชั้นปี',profile.studyYear]]],
   [item.pending?'รายละเอียดคำขอ':'รายละเอียดตำแหน่ง',[['ฝ่าย / หมวดงาน',item.division],['ตำแหน่งที่สมัครเดิม',item.requestedPosition||item.position],['รหัสตำแหน่ง',item.pending?'ยังไม่ออกรหัส':item.code],['ยื่นคำขอเมื่อ',new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'}).format(item.at)]]]
  ]){
   const section=document.createElement('section');section.className='borrow-detail-section';const titleEl=document.createElement('h3');titleEl.className='borrow-detail-section-title';titleEl.textContent=title;const list=document.createElement('dl');list.className='modal-section-grid';
   for(const [label,value] of fields){const field=document.createElement('div'),term=document.createElement('dt'),description=document.createElement('dd');term.className='modal-item-label';description.className='modal-item-value';term.textContent=label;description.textContent=value;field.append(term,description);list.append(field)}section.append(titleEl,list);if(title==='ข้อมูลผู้สมัคร'){section.classList.add('preview-staff-account-profile');const accountBody=document.createElement('div');accountBody.className='preview-staff-account-summary';accountBody.append(identity,list);section.append(accountBody);content.insertBefore(section,workspace)}else pane.append(section);
  }
  const requestSection=pane.lastElementChild;requestSection.append(yearLabel,year,positionLabel,positionInput,reasonLabel,reason);positionLabel.textContent=item.pending?'ตำแหน่งที่จะอนุมัติ':'ปรับตำแหน่ง';positionInput.value=item.position;positionInput.disabled=!canManage(item);
  detail.dataset.stage='review';
  year.value=item.year;year.disabled=!!item.year||selected!=='primary';yearLabel.hidden=year.hidden=!!item.year;
  reason.value='';reasonLabel.hidden=reason.hidden=true;feedback.textContent=!canManage(item)?'บัญชีจำลองนี้ไม่มีสิทธิ์จัดการรายการนี้':!item.year?'คำขอนี้ยังไม่มีปี กรุณาตรวจสอบและกรอกปีก่อนอนุมัติ':'';actions.replaceChildren();
  const confirmAction=action=>{
   if(actor!==selected||!canManage(item)||item.removed)return;
   const targetYear=item.year||year.value.trim();
   const targetPosition=positionInput.value.trim();if(['approve','edit'].includes(action)&&!targetPosition){feedback.textContent='กรุณาระบุตำแหน่ง';positionInput.focus();return}
   if(action==='approve'&&!/^25\d{2}$/.test(targetYear)){feedback.textContent='กรุณาระบุปีการศึกษา พ.ศ. 2500–2599';year.focus();return}
   if(action==='reject'&&!reason.value.trim()){reason.hidden=reasonLabel.hidden=false;feedback.textContent='กรุณาระบุเหตุผลที่ปฏิเสธ';reason.focus();return}
   const rejectionReason=reason.value.trim();
   const label=({approve:'อนุมัติคำขอ',reject:'ไม่อนุมัติคำขอ',revoke:'ถอนตำแหน่ง',edit:'บันทึกตำแหน่ง',pending:'คืนเป็นรออนุมัติ',delete:'ลบคำขอ'})[action];
   feedback.textContent=`ยืนยัน${label}ของ ${item.name}${targetYear?' · ปี '+targetYear:''}?`+(action==='revoke'?' ตำแหน่งปีอื่นยังคงอยู่':'');
   if(['approve','edit'].includes(action))feedback.textContent+=' ตำแหน่ง: '+targetPosition;
   if(action==='delete')feedback.textContent+=' รายการนี้จะถูกลบออกจากประวัติคำขอ';
   if(!item.pending&&['pending','reject','delete'].includes(action))feedback.textContent+=' สิทธิ์จากตำแหน่งของคำขอนี้จะถูกยกเลิก โดยตำแหน่งปีอื่นยังคงอยู่';
   detail.dataset.stage='confirm';year.disabled=true;reason.disabled=true;positionInput.disabled=true;actions.replaceChildren();
   actionButton('previewStaffBack','กลับ',()=>openStaff(item));
   actionButton('previewStaffConfirm','ยืนยัน'+label,()=>{
    if(actor!==selected||!canManage(item)||item.removed)return;
    if(action==='approve'){item.requestedPosition ||= item.position;item.position=targetPosition;item.pending=false;item.year=targetYear;item.code=`SGCU${targetYear.slice(-2)}.0${item.id%3+1}.${String(item.id+1).padStart(3,'0')}`}
    else if(action==='edit'){item.position=targetPosition}
    else if(action==='pending'){item.pending=true;item.code='';item.finalStatus='';item.reason=''}
    else {item.removed=true;item.deleted=action==='delete';item.reason=rejectionReason;item.finalStatus=action}
    detail.close();$('staffApprovalFilterResetBtn').click();
    $(['reject','pending','delete'].includes(action)?'staffApprovalShowPendingBtn':'staffApprovalShowHistoryBtn').click();renderStaff();
    result.textContent=`${label}แล้ว: ${item.name}${targetYear?' · ปี '+targetYear:''} (ข้อมูลจำลอง)`;
    result.tabIndex=-1;result.focus();window.dispatchEvent(new Event('preview:staff-changed'));
   },true);
  };

  reason.disabled=false;
  if(canManage(item)){
   if(item.pending){actionButton('previewStaffDelete','ลบคำขอ',()=>confirmAction('delete'));actionButton('previewStaffReject','ปฏิเสธ',()=>{reasonLabel.hidden=reason.hidden=false;confirmAction('reject')});actionButton('previewStaffApprove','อนุมัติ',()=>confirmAction('approve'),true)}
   else {actionButton('previewStaffDelete','ลบคำขอ',()=>confirmAction('delete'));actionButton('previewStaffPending','คืนเป็นรออนุมัติ',()=>confirmAction('pending'));actionButton('previewStaffReject','เปลี่ยนเป็นไม่อนุมัติ',()=>{reasonLabel.hidden=reason.hidden=false;confirmAction('reject')});actionButton('previewStaffRevoke','ถอนตำแหน่งปี '+item.year,()=>confirmAction('revoke'));actionButton('previewStaffSave','บันทึกตำแหน่ง',()=>confirmAction('edit'),true);}
  }
  pane.append(feedback,actions);
  if(!detail.open)detail.showModal();
  if(restoreFocus)list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});list.scrollLeft=scrollLeft;list.scrollTop=scrollTop;
 }
 window.addEventListener('sgcu:system-admin-updated',()=>{if(detail.open&&detailActor!==selected)detail.close()});
 const dateFormat=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium'});
 function renderStaff(){
  const query=$('staffApprovalSearchInput').value.trim().toLowerCase(),division=$('staffApprovalDivisionFilter').value,position=$('staffApprovalPositionFilter').value,sort=$('staffApprovalSortFilter').value;
  const filtered=records.filter(r=>!r.removed&&(division==='all'||division===r.division)&&(position==='all'||position===r.position)&&[r.name,r.email,r.position,r.division,r.code,r.year].join(' ').toLowerCase().includes(query)).sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'th'):sort==='oldest'?a.at-b.at:b.at-a.at);
  for(const pending of [true,false]){
   const body=$(pending?'staffApprovalPendingBody':'staffApprovalHistoryBody'),matching=filtered.filter(r=>r.pending===pending),items=pending?matching:[...new Map(matching.map(r=>[r.email,r])).values()];body.replaceChildren();
   for(const item of items){
    const row=document.createElement('tr');
    {row.className='preview-staff-request-row';row.tabIndex=0;row.setAttribute('aria-label',(pending?'ตรวจคำขอของ ':'รายละเอียดผู้ปฏิบัติงาน ')+item.name);row.onclick=event=>{if(!event.target.closest('button,input,select,a'))openStaff(item)};row.onkeydown=event=>{if(event.target===row&&['Enter',' '].includes(event.key)){event.preventDefault();openStaff(item)}}}
    const select=document.createElement('td');select.className='staff-bulk-select-cell';row.append(select);
    const person=document.createElement('td');person.dataset.label=pending?'ผู้สมัคร':'ผู้ที่ถูกอนุมัติ';
    const button=document.createElement('button');button.type='button';button.className='staff-request-name-btn';button.textContent=item.name;button.onclick=()=>openStaff(item);
    const email=document.createElement('div');email.className='section-text-sm';email.textContent=item.email;email.style.overflowWrap='anywhere';person.append(button,email);row.append(person);
    const assignments=pending?[item]:records.filter(r=>!r.pending&&!r.removed&&r.email===item.email);
    const cells=pending?[['เวลายื่นคำขอ',dateFormat.format(item.at)],['ตำแหน่งที่ขอ',item.position+' · '+(item.year||'ยังไม่ระบุปี')]]:[];
    for(const [label,text] of cells){const td=document.createElement('td');td.dataset.label=label;td.textContent=text;td.style.whiteSpace='pre-line';row.append(td)}
    if(!pending){const td=document.createElement('td');td.dataset.label='ตำแหน่ง';const list=document.createElement('div');list.className='staff-account-assignments';
     for(const assignment of assignments.slice(0,2)){const entry=document.createElement('div'),title=document.createElement('div'),meta=document.createElement('div');entry.className='staff-account-assignment';title.className='staff-account-assignment-title';meta.className='staff-account-assignment-meta';title.textContent=assignment.position;meta.textContent='ปี '+assignment.year+' · '+assignment.code;entry.append(title,meta);list.append(entry)}
     if(assignments.length>2){const more=document.createElement('div');more.className='staff-account-assignment-more';more.textContent='อีก '+(assignments.length-2)+' ตำแหน่ง · กดรายการเพื่อดูทั้งหมด';list.append(more)}td.append(list);const count=document.createElement('td');count.dataset.label='จำนวนตำแหน่ง';count.textContent=assignments.length+' ตำแหน่ง';row.append(td,count)}body.append(row);
   }
   if(!items.length){const empty=emptyRows[pending?'pending':'current'].cloneNode(true);empty.querySelector('strong').textContent='ไม่พบรายการที่ตรงกับตัวกรอง';empty.querySelector('p').textContent='ลองเปลี่ยนคำค้นหาหรือล้างตัวกรอง';body.append(empty)}
  }
  const current=$('staffApprovalShowHistoryBtn').getAttribute('aria-selected')==='true';
  $('staffApprovalPanelCaption').textContent=current?`แสดง ${new Set(filtered.filter(r=>!r.pending).map(r=>r.email)).size} บัญชี · ${filtered.filter(r=>!r.pending).length} ตำแหน่ง · ข้อมูลจำลอง`:`แสดง ${filtered.filter(r=>r.pending).length} คำขอ · ข้อมูลจำลอง`;
 }
 for(const id of ['staffApprovalDivisionFilter','staffApprovalPositionFilter','staffApprovalSortFilter'])$(id).addEventListener('change',renderStaff);
 $('staffApprovalSearchInput').addEventListener('input',renderStaff);
 $('staffApprovalFilterResetBtn').onclick=()=>{for(const id of ['staffApprovalDivisionFilter','staffApprovalPositionFilter'])$(id).value='all';$('staffApprovalSortFilter').value='newest';$('staffApprovalSearchInput').value='';renderStaff();showNotice()};
 for(const id of ['staffApprovalShowPendingBtn','staffApprovalShowHistoryBtn'])$(id).addEventListener('click',renderStaff);
 renderStaff();staffSimulation={records,renderStaff};
 if(new URLSearchParams(location.search).get('previewReview')==='1')openStaff(records.find(r=>r.id===100)||records[10]);
}

// Keep test controls separate from the actual application interface.
const settings=document.createElement('details');settings.id='previewSettings';
const summary=document.createElement('summary');summary.textContent='ตั้งค่าหน้าทดสอบ';settings.append(summary);
const settingsBody=document.createElement('div');settingsBody.className='preview-settings-body';settings.append(settingsBody);bar.append(settings);
function previewGroup(title,nodes){const group=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=title;group.append(legend,...nodes);settingsBody.append(group)}
const hubLink=bar.querySelector('a[href="/acceptance"]');
previewGroup('บัญชีทดสอบ',[$('previewIdentity').closest('label')]);
previewGroup('หน้าเข้าสู่ระบบ',[$('previewLoginState').closest('label'),$('previewInviteScenario')]);
previewGroup('ชุดข้อมูลจำลอง',[$('previewReset'),$('previewLargeData'),$('previewStaffData'),hubLink]);
$('previewReset').textContent='แอดมิน: ชุดเริ่มต้น';$('previewLargeData').textContent='แอดมิน: ข้อมูลเยอะ';$('previewStaffData').textContent='สตาฟ: คำขอและรายชื่อ';
settingsBody.append($('previewSiteNotice'));
const previewTitle=document.createElement('span');previewTitle.className='preview-compact-title';previewTitle.textContent='หน้าทดสอบ · ข้อมูลจำลอง';
const activeSetup=document.createElement('span');activeSetup.id='previewActiveSetup';
function updateSetup(){activeSetup.textContent=(new URLSearchParams(location.search).get('previewStaff')==='1'?'ข้อมูลสตาฟ':largeFixture?'ข้อมูลแอดมินชุดใหญ่':'ข้อมูลแอดมินเริ่มต้น')+' · '+$('previewIdentity').selectedOptions[0].textContent}
$('previewIdentity').addEventListener('change',updateSetup);window.addEventListener('sgcu:system-admin-updated',updateSetup);updateSetup();
bar.replaceChildren(previewTitle,activeSetup,settings);

// Applicant UX uses the real form markup, with local-only requests linked to the staff fixture.
const applyScenario=document.createElement('button');applyScenario.id='previewApplyScenario';applyScenario.type='button';applyScenario.textContent='ทดลองสมัครเป็นสตาฟ';
settingsBody.querySelectorAll('fieldset')[1].append(applyScenario);
applyScenario.onclick=()=>{location.href='/?previewStaff=1&previewApply=1#login'};
if(staffSimulation){
 const modal=$('staffApplicationModal'),form=$('staffApplicationForm'),division=$('staffApplicationDivision'),level=$('staffApplicationLevel'),submit=$('staffApplicationSubmitBtn');
 const choices=[['ฝ่ายเหรัญญิก',['ผู้ช่วยเหรัญญิก','เลขานุการฝ่ายเหรัญญิก']],['ฝ่ายกิจการนิสิต',['สตาฟกิจกรรม','หัวหน้าสตาฟกิจกรรม']],['ฝ่ายประชาสัมพันธ์',['สตาฟสื่อสารองค์กร','หัวหน้าสตาฟสื่อสารองค์กร']]];
 const option=(value,text)=>{const el=document.createElement('option');el.value=value;el.textContent=text;return el};
 division.replaceChildren(option('','เลือกฝ่าย / หมวดงาน'),...choices.map(([label],i)=>option(String(i),label)));division.required=true;level.required=true;
 function resolvePosition(){const value=level.value;$('staffApplicationPosition').value=value;$('staffApplicationResolvedPosition').value=value}
 function updateLevels(){level.replaceChildren(option('','เลือกตำแหน่ง'),...(choices[division.value]?.[1]||[]).map(label=>option(label,label)));level.disabled=division.value==='';resolvePosition()}
 division.onchange=updateLevels;level.onchange=resolvePosition;updateLevels();
 function renderMine(){
  const mine=staffSimulation.records.filter(r=>r.email===auth.currentUser.email&&!r.deleted),pending=mine.some(r=>r.pending&&!r.removed);
  $('staffApplicationProfileHint').textContent='บัญชีที่สมัคร: '+auth.currentUser.email;
  submit.disabled=pending;$('staffApplicationMessage').textContent='';
  $('staffApplicationListCaption').textContent=`แสดง ${mine.length} รายการ`;
  const body=$('staffApplicationMyTableBody');body.replaceChildren();
  if(!mine.length){const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=4;cell.className='list-empty-cell';const empty=document.createElement('div'),heading=document.createElement('strong'),description=document.createElement('p');empty.className='list-empty-state';heading.textContent='ยังไม่มีคำขอสมัครสตาฟ';description.textContent='เมื่อมีรายการใหม่ รายการจะแสดงในส่วนนี้';const icon=$('systemAdminMembersEmpty').querySelector('.list-empty-state-icon').cloneNode(true);icon.querySelector('svg').innerHTML='<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>';empty.append(icon,heading,description);cell.append(empty);row.append(cell);body.append(row)}
  for(const item of mine){const row=document.createElement('tr');for(const [label,text] of [['เวลายื่นคำขอ',new Intl.DateTimeFormat('th-TH',{dateStyle:'medium'}).format(item.at)],['ตำแหน่ง',item.position+' · ปี '+item.year],['สถานะ',item.finalStatus==='reject'?'ไม่อนุมัติ':item.finalStatus==='revoke'?'ถอนตำแหน่งแล้ว':item.pending?'รออนุมัติ':'อนุมัติแล้ว'],['หมายเหตุจากผู้อนุมัติ',item.reason||'—']]){const cell=document.createElement('td');cell.dataset.label=label;cell.textContent=text;row.append(cell)}body.append(row)}
 }
 let applicationUser='';
 function openApplication(){
  applicationUser=auth.currentUser.uid;renderMine();if(!$('staffApplicationAcademicYear').value)$('staffApplicationAcademicYear').value='2569';
  modal.classList.add('show');modal.setAttribute('aria-hidden','false');document.body.classList.add('preview-application-open');$('staffApplicationAcademicYear').focus();
 }
 function closeApplication(){modal.classList.remove('show');modal.setAttribute('aria-hidden','true');document.body.classList.remove('preview-application-open');$('loginHelpApplyBtn').focus()}
 $('loginHelpApplyBtn').onclick=openApplication;$('staffApplicationModalClose').onclick=closeApplication;
 modal.addEventListener('click',event=>{if(event.target===modal)closeApplication()});
 modal.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();closeApplication()}
  if(event.key==='Tab'){const focusable=[...modal.querySelectorAll('button,input,select,textarea,a[href]')].filter(el=>!el.disabled&&el.type!=='hidden'&&el.getClientRects().length);const first=focusable[0],last=focusable.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}}
 });
 form.onsubmit=event=>{
  event.preventDefault();if(!form.reportValidity()||!/^25\d{2}$/.test($('staffApplicationAcademicYear').value)||!level.value)return;
  if(staffSimulation.records.some(r=>r.email===auth.currentUser.email&&r.pending&&!r.removed)){renderMine();return}
  const id=Math.max(...staffSimulation.records.map(r=>r.id))+1;
  staffSimulation.records.push({id,name:'ผู้สมัครตัวอย่าง',email:auth.currentUser.email,division:choices[division.value][0],position:level.value,year:$('staffApplicationAcademicYear').value,pending:true,at:new Date(),code:''});
  staffSimulation.renderStaff();renderMine();$('staffApplicationMyTableBody').tabIndex=-1;$('staffApplicationMyTableBody').focus();
 };
 window.addEventListener('preview:staff-changed',renderMine);
 window.addEventListener('sgcu:system-admin-updated',()=>{if(modal.classList.contains('show')&&applicationUser!==auth.currentUser.uid)closeApplication();renderMine()});
 const journey=document.createElement('nav');journey.className='preview-staff-journey';journey.setAttribute('aria-label','ขั้นตอนทดสอบสมัครสตาฟ');
 const journeyTitle=document.createElement('strong');journeyTitle.textContent='ทดลองตั้งแต่สมัครจนทราบผล';journey.append(journeyTitle);
 function switchJourneyAccount(account){$('previewIdentity').value=account;chooseAccount(account);loginStateSelect.value='signed-in';renderLoginState()}
 for(const [label,run] of [
  ['1. สมัครเป็นสตาฟ',()=>{switchJourneyAccount('backup');navigate('login');openApplication()}],
  ['2. ตรวจคำขอ',()=>{closeApplication();switchJourneyAccount('primary');navigate('staff-approval');$('staffApprovalShowPendingBtn').click();$('staffApprovalFilterResetBtn').click();$('staffApprovalSearchInput').value='backup@example.com';$('staffApprovalSearchInput').dispatchEvent(new Event('input',{bubbles:true}));staffSimulation.renderStaff()}],
  ['3. ดูผลคำขอ',()=>{switchJourneyAccount('backup');navigate('login');openApplication();$('staffApplicationMyTableBody').scrollIntoView({block:'nearest'})}]
 ]){const button=document.createElement('button');button.type='button';button.className='btn-ghost';button.textContent=label;button.onclick=run;journey.append(button)}
 const note=document.createElement('span');note.textContent='ข้อมูลจำลอง · ทำต่อในแท็บนี้โดยไม่รีโหลด';journey.append(note);$('previewSiteBar').after(journey);
 if(new URLSearchParams(location.search).get('previewApply')==='1'){
  $('previewIdentity').value='backup';chooseAccount('backup');loginStateSelect.value='signed-in';renderLoginState();navigate('login');openApplication();
 }
}
