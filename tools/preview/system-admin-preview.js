import { setupAdminInvitations } from '/invite.js';
import { setupSystemAdminAccess } from '/bridge.mjs';
const $=id=>document.getElementById(id);
const accounts={primary:{uid:'primary',email:'primary@example.com'},backup:{uid:'backup',email:'backup@example.com'},head:{uid:'head',email:'head@example.com'}};
const audit=[];
function auditEvent(action, actor, email){audit.unshift({id:String(audit.length+1),action,actorEmail:accounts[actor]?.email||actor,targetEmail:email,at:new Date().toISOString()})}
let selected='primary',members=[accounts.primary],invitations=[],acceptedInvites=new Set(),offline=false,step=1,staffMode=false,workspace=false,positions=false;
const makeUser=id=>({...accounts[id],emailVerified:true,getIdToken:async()=>id});
const auth={currentUser:makeUser(selected),app:{options:{projectId:'demo-budget-meeting'}}};window.sgcuAuth={auth};
const listeners=new Map();let changeUser;
const push=(path,data)=>listeners.get(path)?.({exists:()=>data!==null,data:()=>data,metadata:{fromCache:offline}});
function emit(){const u=auth.currentUser;push('systemAccess/status',{initialized:true});push('systemAdminGrants/'+u.uid,{uid:u.uid,email:u.email,active:members.some(m=>m.uid===u.uid)});}
setupSystemAdminAccess({auth,db:{},doc:(_,...p)=>p.join('/'),onAuthStateChanged:(_,fn)=>{changeUser=fn;fn(auth.currentUser)},onSnapshot:(path,options,next)=>{listeners.set(path,next);return()=>listeners.delete(path)}});
const steps=[null,
 ['เริ่มจากโหมดสตาฟ','บนเว็บจริง ให้เปลี่ยนจากโหมดทั่วไปเป็นโหมดสตาฟก่อน','เปิดโหมดสตาฟ →','สิ่งที่ควรเห็น: เมนู “สตาฟและคำขอ”','previewStaffMode'],
 ['เปิดหน้าสตาฟและคำขอ','กดเมนู “สตาฟและคำขอ” ที่เพิ่งปรากฏใต้ชื่อเว็บไซต์','เปิดสตาฟและคำขอ →','สิ่งที่ควรเห็น: หน้า Staff พร้อมแท็บ “สมาชิกและคำขอ” และ “ตั้งค่าตำแหน่ง”','previewStaffMenu'],
 ['เลือกสมาชิกและคำขอ','การเชิญและถอนแอดมินอยู่ในแท็บ “สมาชิกและคำขอ”','เปิดสมาชิกและคำขอ →','สิ่งที่ควรเห็น: ส่วน “แอดมินระบบ” อยู่เหนือรายชื่อสตาฟ','staffManagementPeopleTab'],
 ['ลองเชิญแอดมินสำรอง','กรอก backup@example.com ในช่องอีเมล แล้วกด “เชิญแอดมินระบบ” ปุ่มด้านล่างช่วยกรอกอีเมลให้ แต่ยังไม่บันทึก','กรอกอีเมลตัวอย่างให้ →','สิ่งที่ควรเห็น: backup@example.com อยู่ในคำเชิญที่รอรับ จากนั้นสลับเป็นบัญชีสำรอง กดรับคำเชิญแอดมิน แล้วกรอกข้อมูลและยอมรับ','systemAdminEmail'],
 ['เพิ่มสำเร็จ — ลองตรวจสิทธิ์','กดปุ่มด้านล่างเพื่อลองเป็นหัวหน้าสตาฟ ฟอร์มเพิ่มและปุ่มถอนต้องหายไป จากนั้นสลับเป็น “บัญชีสำรอง” จากช่อง “บัญชีที่กำลังทดลอง” ด้านบนเพื่อลองจัดการด้วยบัญชีใหม่','ลองเป็นหัวหน้าสตาฟ →','สิ่งที่ควรเห็น: หัวหน้าสตาฟจัดการแอดมินไม่ได้ แต่บัญชีสำรองที่เพิ่งเพิ่มจัดการได้','systemAdminPanel']];
function updateGuide(){
 document.querySelectorAll('.preview-highlight').forEach(el=>el.classList.remove('preview-highlight'));
 const [title,text,action,expected,target]=steps[step];
 $('guideCount').textContent='ขั้นที่ '+step+' / 5';$('guideTitle').textContent=title;$('guideText').textContent=text;$('guideAction').textContent=action;$('guideExpected').textContent=expected;
 document.querySelectorAll('[data-step]').forEach(el=>{el.classList.toggle('done',Number(el.dataset.step)<step);if(Number(el.dataset.step)===step)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current')});
 $(target)?.classList.add('preview-highlight');
}
function navigate(){
 $('previewNav').hidden=!staffMode;$('previewWelcome').hidden=workspace&&staffMode;$('previewWorkspace').hidden=!workspace||!staffMode;
 $('previewGeneralMode').setAttribute('aria-pressed',String(!staffMode));$('previewStaffMode').setAttribute('aria-pressed',String(staffMode));
 $('previewPeople').hidden=positions;$('previewPositions').hidden=!positions;
 for(const [id,on] of [['staffManagementPeopleTab',!positions],['staffManagementPositionTab',positions]]){$(id).setAttribute('aria-selected',String(on));$(id).classList.toggle('is-active',on)}
 $('previewBreadcrumb').textContent=!staffMode?'โหมดทั่วไป':'โหมดสตาฟ'+(workspace?' › สตาฟและคำขอ › '+(positions?'ตั้งค่าตำแหน่ง':'สมาชิกและคำขอ › แอดมินระบบ'):'');
 step=!staffMode?1:!workspace?2:positions?3:members.some(m=>m.uid==='backup')?5:4;updateGuide();
}
function focusTarget(id){$(id).scrollIntoView({behavior:'smooth',block:'center'});$(id).focus({preventScroll:true});}
function chooseAccount(value){selected=value;$('previewIdentity').value=value;auth.currentUser=makeUser(selected);changeUser(auth.currentUser);emit();$('previewAccount').textContent='บัญชีจำลอง: '+({primary:'แอดมินหลัก',backup:'บัญชีสำรอง',head:'หัวหน้าสตาฟ'}[selected]);$('previewFeedback').textContent=members.some(m=>m.uid===selected)?'บัญชีนี้มีตำแหน่งแอดมินระบบ จัดการได้':'บัญชีนี้ไม่มีตำแหน่งแอดมินระบบ ฟอร์มและรายชื่อจึงถูกซ่อน';}
window.fetch=async (_url,options)=>{
 const {action,email,invitationId,profile,cursor}=JSON.parse(options.body),actor=options.headers.Authorization.replace('Bearer ','');const response=(ok,data)=>({ok,json:async()=>data});
 if(offline)throw Error('ออฟไลน์: กรุณาเชื่อมต่อใหม่');
 const person=accounts[actor],pending=invitations.find(i=>i.email===person?.email);
 if(action==='invitation')return response(true,{status:pending?'pending':acceptedInvites.has(person?.email)?'accepted':'none',email:person?.email,invitationId:pending?.invitationId,invitedBy:'primary@example.com'});
 if(action==='acceptInvite'){
  if(!pending||pending.invitationId!==invitationId)return response(false,{error:'ไม่พบคำเชิญที่รอรับ'});
  if(!profile.firstName||!profile.lastName||!profile.nickname||!/^0\d{9}$/.test(profile.phone))return response(false,{error:'กรอกข้อมูลให้ครบ'});
  auditEvent(action,actor,person.email);members.push(person);invitations=invitations.filter(i=>i!==pending);acceptedInvites.add(person.email);emit();navigate();return response(true,{accepted:true});
 }
 if(!members.some(m=>m.uid===actor))return response(false,{error:'เฉพาะแอดมินระบบ'});
 if(action==='history'){const offset=cursor?audit.findIndex(e=>e.id===cursor)+1:0;const events=audit.slice(offset,offset+20);return response(true,{events,nextCursor:audit.length>offset+20?events.at(-1).id:null})}
 if(action==='invite'){if(members.some(m=>m.email===email)||invitations.some(i=>i.email===email))return response(false,{error:'บัญชีนี้เป็นแอดมินหรือมีคำเชิญแล้ว'});invitations.push({email,invitationId:String(Date.now())});auditEvent(action,actor,email)}
 if(action==='cancelInvite'){invitations=invitations.filter(i=>i.invitationId!==invitationId);auditEvent(action,actor,email)}

 if(action==='revoke'){if(members.length===1)return response(false,{error:'ไม่สามารถถอนแอดมินคนสุดท้าย'});members=members.filter(m=>m.email!==email);auditEvent(action,actor,email)}
 emit();navigate();return response(true,{initialized:true,members:[...members],invitations:[...invitations]});
};
$('previewStaffMode').onclick=()=>{staffMode=true;navigate()};$('previewGeneralMode').onclick=()=>{staffMode=false;navigate()};
$('previewStaffMenu').onclick=()=>{workspace=true;navigate()};
$('staffManagementPositionTab').onclick=()=>{positions=true;navigate()};$('staffManagementPeopleTab').onclick=()=>{positions=false;navigate()};
$('guideAction').onclick=()=>{if(step===1){$('previewStaffMode').click();focusTarget('previewStaffMenu')}else if(step===2){$('previewStaffMenu').click();focusTarget('staffManagementPositionTab')}else if(step===3){$('staffManagementPeopleTab').click();focusTarget('systemAdminEmail')}else if(step===4){if(!window.sgcuSystemAdminAccess.isAdmin()){offline=false;chooseAccount('primary')} $('systemAdminEmail').value='backup@example.com';focusTarget('systemAdminEmail')}else{chooseAccount('head');focusTarget('systemAdminPanel')}};
$('previewIdentity').onchange=e=>chooseAccount(e.target.value);
$('previewReturnPrimary').onclick=()=>{offline=false;$('previewOffline').textContent='จำลองออฟไลน์';chooseAccount('primary');if(!members.some(m=>m.uid==='primary')){$('previewAdvanced').open=true;$('previewFeedback').textContent='บัญชีหลักถูกถอนสิทธิ์ในการทดลองแล้ว ให้เลือกบัญชีสำรอง หรือกดเริ่มทดลองใหม่';}};
$('previewRevoke').onclick=()=>{if(!members.some(m=>m.uid===selected)){$('previewFeedback').textContent='บัญชีนี้ไม่มีสิทธิ์แอดมินอยู่แล้ว';return}if(members.length===1){$('previewFeedback').textContent='เพิ่มบัญชีสำรองก่อน เพื่อไม่ถอนแอดมินคนสุดท้าย';return}members=members.filter(m=>m.uid!==selected);emit();$('previewFeedback').textContent='ถอนสิทธิ์บัญชีที่กำลังทดลองแล้ว — ฟอร์มและรายชื่อต้องหายไป';navigate()};
$('previewOffline').onclick=e=>{offline=!offline;e.target.textContent=offline?'เชื่อมต่อใหม่':'จำลองออฟไลน์';emit();$('previewFeedback').textContent=offline?'ออฟไลน์: ฟอร์มจัดการต้องถูกซ่อน':'เชื่อมต่อแล้ว: ตรวจสิทธิ์บัญชีอีกครั้ง'};
$('previewReset').onclick=()=>location.reload();
const inviteAuth={currentUser:null,app:auth.app};
setupAdminInvitations({auth:inviteAuth,mainAuth:auth,GoogleAuthProvider:class{setCustomParameters(){}},signInWithPopup:async()=>{inviteAuth.currentUser=makeUser(selected)},signOut:async()=>{inviteAuth.currentUser=null},updateCurrentUser:async(_,user)=>chooseAccount(user.uid),emulator:true});
emit();await import('/admin.js');navigate();
