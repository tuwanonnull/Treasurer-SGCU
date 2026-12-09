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

window.fetch=async (_url,options)=>{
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
function renderMode(){
 const role=mode==='staff'?'staff':'general';
 document.querySelectorAll('[data-role-nav]').forEach(el=>el.style.display=el.dataset.roleNav===role?'':'none');
 document.querySelectorAll('[data-mobile-bottom-nav]').forEach(el=>el.style.display=el.dataset.mobileBottomNav===role?'contents':'none');
 document.querySelectorAll('.mobile-menu-group[data-mobile-nav]').forEach(el=>el.style.display=el.dataset.mobileNav===role?'':'none');
 document.querySelectorAll('.staff-mode-toggle').forEach(el=>{el.hidden=false;el.style.display='flex';el.dataset.mode=mode});
 document.querySelectorAll('[data-staff-mode]').forEach(el=>{el.classList.toggle('is-active',el.dataset.staffMode===mode);el.setAttribute('aria-pressed',String(el.dataset.staffMode===mode))});
}
function navigate(page){
 if(page==='system-admin-staff'&&!window.sgcuSystemAdminAccess.isAdmin())page='staff-approval';
 const target=[...document.querySelectorAll('.page-view')].find(el=>el.dataset.page===page);if(!target)return;
 closeMenus();document.querySelectorAll('.page-view').forEach(el=>el.classList.toggle('active',el===target));
 document.querySelectorAll('a[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
 history.replaceState(null,'','#'+page);window.scrollTo(0,0);
 window.dispatchEvent(new CustomEvent('sgcu:page-active',{detail:{page}}));
 $('previewSiteNotice').textContent=['system-admin-staff','login'].includes(page)?'ทดลองเชิญ รับคำเชิญ และถอนแอดมินด้วยข้อมูลจำลอง':'หน้านี้แสดงโครงหน้าเว็บจริงเพื่อดูการจัดวาง ยังไม่ได้เชื่อมข้อมูลหรือการบันทึกของบริการนี้';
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
$('staffManagementAcademicYear').value='2569';
for(const [id,title,description] of [
 ['staffApprovalPendingBody','ไม่มีคำขอที่รออนุมัติ','เมื่อมีคำขอสมัครสตาฟใหม่ รายการจะแสดงที่นี่'],
 ['staffApprovalHistoryBody','ยังไม่มีสตาฟที่ได้รับอนุมัติ','เมื่ออนุมัติคำขอแล้ว รายชื่อสตาฟจะแสดงที่นี่']
]) {
 const row=document.createElement('tr'),cell=document.createElement('td'),empty=document.createElement('div');
 cell.colSpan=id==='staffApprovalPendingBody'?5:4;cell.className='list-empty-cell';empty.className='list-empty-state';
 const icon=$('systemAdminMembersEmpty').querySelector('.list-empty-state-icon').cloneNode(true),heading=document.createElement('strong'),text=document.createElement('p');
 heading.textContent=title;text.textContent=description;empty.append(icon,heading,text);cell.append(empty);row.append(cell);$(id).replaceChildren(row);
}
$('previewIdentity').onchange=e=>{chooseAccount(e.target.value);$('userInfo').textContent=auth.currentUser.email};
$('previewReset').onclick=()=>{if(confirm('เริ่มข้อมูลจำลองแอดมินใหม่?'))location.href=location.pathname+'#system-admin-staff'};
$('userInfo').textContent=auth.currentUser.email;
$('themePreference').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark'};
// Other services remain layout previews. Their production scripts and APIs are not loaded.
const supported='#systemAdminPanel,#adminInvitePanel';
document.querySelectorAll('.page-view form').forEach(form=>{if(!form.closest(supported))form.addEventListener('submit',e=>{e.preventDefault();$('previewSiteNotice').textContent='ส่วนนี้ใช้ดูการจัดวาง ยังไม่มีการบันทึกในหน้าทดสอบทั้งเว็บ'})});
document.querySelectorAll('.page-view button').forEach(button=>{if(!button.closest(supported)&&!button.onclick&&!button.matches('#adminInviteOpen,[data-staff-mode],#themePreference'))button.addEventListener('click',()=>{$('previewSiteNotice').textContent='ส่วนนี้ยังเป็นตัวอย่างการจัดวาง ใช้ชุดทดสอบ 5 หมวดเพื่อทดสอบโฟลที่เกี่ยวข้อง'})});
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
