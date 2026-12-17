export const groups = [
  {id:'rooms',label:'จองห้อง'}, {id:'borrowing',label:'ยืมพัสดุ'}, {id:'budget',label:'งบประมาณ'},
  {id:'personnel',label:'เจ้าหน้าที่และสิทธิ์'}, {id:'organizations',label:'องค์กรและผู้แทน'}, {id:'content',label:'ข่าวและเอกสาร'}, {id:'configuration',label:'การตั้งค่า'}
];
const op=(id,group,label,method,policy,resource,action=null,entityType=null,transition='—')=>({id,group,label,method,policy,resource,action,entityType,transition});
export const operations = [
  op('booking-create','rooms','ส่งคำขอจองห้อง','create','signedIn','meetingRoomBookings','booking.created','meetingRoomBooking','ยังไม่มีรายการ → รออนุมัติ'),
  op('booking-approve','rooms','อนุมัติการจอง','update','staff','meetingRoomBookings','booking.status_updated_by_staff','meetingRoomBooking','รออนุมัติ → อนุมัติ'),
  op('booking-reject','rooms','ปฏิเสธการจอง','update','staff','meetingRoomBookings','booking.status_updated_by_staff','meetingRoomBooking','รออนุมัติ → ปฏิเสธ'),
  op('booking-cancel','rooms','เจ้าของขอยกเลิก','update','bookingOwner','meetingRoomBookings','booking.cancelled_by_requester','meetingRoomBooking','รออนุมัติ → ขอยกเลิก'),
  op('booking-delete','rooms','ลบคำขอจอง','delete','staff','meetingRoomBookings','booking.deleted_by_staff','meetingRoomBooking','รออนุมัติ → ลบ'),
  op('rooms','rooms','เพิ่มห้อง','create','staff','meetingRooms','meeting_room.created','meetingRoom'),
  op('holidays','rooms','เพิ่มวันงดจอง','create','staff','meetingRoomHolidays','meeting_holiday.created','meetingRoomHoliday'),
  op('borrow-create','borrowing','ส่งคำขอยืม','create','signedIn','borrowAssetRequests','borrow.request.create','borrowAssetRequest','ยังไม่มีรายการ → รออนุมัติ'),
  op('borrow-read','borrowing','อ่านคำขอยืมของตัวเอง','read','borrowReader','borrowAssetRequests'),
  op('borrow-status','borrowing','อนุมัติคำขอยืม','update','annualBorrow','borrowAssetRequests','borrow.request.status_update','borrowAssetRequest','รออนุมัติ → อนุมัติ'),
  op('borrow-return','borrowing','บันทึกคืนพัสดุ','update','annualBorrow','borrowAssetRequests','borrow.request.status_update','borrowAssetRequest','รับพัสดุแล้ว → คืนแล้ว'),
  op('borrow-delete','borrowing','ลบคำขอยืม','delete','annualBorrow','borrowAssetRequests','borrow.request.delete','borrowAssetRequest','รออนุมัติ → ลบ'),
  op('borrow-catalog','borrowing','เพิ่มรายการพัสดุ','create','staff','borrowAssetCatalog'),
  op('borrow-stock','borrowing','อัปเดตยอดจองพัสดุ','update','staff','borrowAssetStockReservations'),
  op('budget-meeting','budget','เปิดการประชุมงบประมาณ','create','annualBudget','budgetMeetings'),
  op('budget-poll','budget','สร้างโพล','create','annualBudget','budgetMeetingPolls'),
  op('budget-settings','budget','แก้การตั้งค่างบประมาณรายปี','update','annualBudget','budgetApprovalSettings','budget.settings.update','budgetApprovalSettings'),
  op('budget-request','budget','เปลี่ยนสถานะคำของบประมาณ','update','annualBudget','budgetApprovalRequests','budget.request.update','budgetApprovalRequest','รอพิจารณา → อนุมัติ'),
  op('staff-application','personnel','สมัครเจ้าหน้าที่','create','signedIn','staffApplications','staff.application.create','staffApplication','ยังไม่มีรายการ → รออนุมัติ'),
  op('positions','personnel','เพิ่มตำแหน่งเจ้าหน้าที่','create','head','staffPositionCatalog','staff.position.create','staffPosition'),
  op('email-access','personnel','อนุมัติสิทธิ์อีเมลชั่วคราว','create','head','authEmailAccess','staff.auth_access.upsert','authEmailAccess','ยังไม่มีสิทธิ์ → อนุมัติ'),
  op('profile','personnel','บันทึกโปรไฟล์ตัวเอง','update','profileOwner','userProfiles'),
  op('organizations','organizations','เพิ่มองค์กร','create','staff','organizationCatalog','staff.organization_catalog.upsert','organizationCatalogItem'),
  op('representative-apply','organizations','สมัครผู้แทนองค์กร','create','signedIn','organizationRepresentativeApplications',null,null,'ยังไม่มีรายการ → รออนุมัติ'),
  op('representative-review','organizations','อนุมัติผู้แทนองค์กร','update','annualHead','organizationRepresentativeApplications','staff.org_representative.status_update','orgRepresentativeApplication','รออนุมัติ → อนุมัติ'),
  op('news','content','สร้างข่าวฉบับร่าง','create','staff','newsItems','content.news.create','newsItem'),
  op('news-publish','content','เผยแพร่ข่าว','update','staff','newsItems','content.news.update','newsItem','ฉบับร่าง → เผยแพร่'),
  op('documents','content','เพิ่มเอกสารดาวน์โหลด','create','staff','downloadDocuments','content.document.create','downloadDocument'),
  op('cache','content','ปรับปรุงรายการแคช','update','staff','publicCache','content.news.import','newsItem'),
  op('settings','configuration','แก้การตั้งค่าระบบ','update','head','appSettings')
];
export const actors = [
  ...['member','staff','head','admin'].flatMap(role=>['university','external'].map(emailType=>({id:`${role}-${emailType}`,role,emailType,state:'active'}))),
  ...['expired','revoked','inactive','wrongYear','profileExpired'].map(state=>({id:`staff-external-${state}`,role:'staff',emailType:'external',state})),
  ...['inactive','wrongYear','profileExpired'].map(state=>({id:`staff-university-${state}`,role:'staff',emailType:'university',state})),
  {id:'guest',role:'guest',emailType:'none',state:'signedOut'}
];
const roles={member:'ผู้ใช้งานทั่วไป',staff:'เจ้าหน้าที่',head:'หัวหน้าเจ้าหน้าที่',admin:'แอดมินระบบ',guest:'ผู้ไม่ได้เข้าสู่ระบบ'};
const states={active:'สิทธิ์ใช้งานปกติ',expired:'สิทธิ์อีเมลหมดอายุ',revoked:'สิทธิ์อีเมลถูกเพิกถอน',inactive:'ตำแหน่งไม่ active',wrongYear:'สิทธิ์เฉพาะปี 2568',profileExpired:'สิทธิ์ตำแหน่งหมดอายุ',signedOut:'ไม่มีบัญชีที่ยืนยันตัวตน'};
for(const a of actors){a.roleLabel=roles[a.role];a.emailLabel=a.emailType==='university'?'อีเมลมหาวิทยาลัย':a.emailType==='external'?'อีเมลภายนอก':'ไม่เข้าสู่ระบบ';a.stateLabel=states[a.state];a.label=`${a.roleLabel} · ${a.emailLabel}${a.state==='active'?'':' · '+a.stateLabel}`;}
export const scenarios = [
 {id:'normal',label:'การทำงานปกติ',description:'สิทธิ์และข้อมูลตรงตามเงื่อนไขที่เลือก'},
 {id:'runtime-paused',label:'ระบบหยุดรับการเขียน',description:'จำลองการพักเขียนข้อมูลทั้งระบบ'},
 {id:'cohort-paused',label:'หมวดงานหยุดรับการเขียน',description:'พักเฉพาะหมวดงานของรายการนี้'},
 {id:'other-owner',label:'ทำรายการของคนอื่น',description:'เปลี่ยนเจ้าของคำขอหรือโปรไฟล์ให้เป็นอีกบัญชี'},
 {id:'forged-audit',label:'ผู้ดำเนินการในประวัติไม่ตรง',description:'เปลี่ยน UID ใน audit ให้เป็นบัญชีอื่น'},
 {id:'missing-audit',label:'ไม่บันทึกประวัติการจอง',description:'ทดสอบว่าการจองถูกย้อนกลับเมื่อไม่มี audit ใน commit เดียวกัน'}
];
export function supports(op,scenario){
 if(scenario==='other-owner')return ['booking-create','booking-cancel','borrow-create','borrow-read','profile','staff-application','representative-apply'].includes(op.id);
 if(scenario==='forged-audit')return !!op.action;
 if(scenario==='missing-audit')return op.resource==='meetingRoomBookings';
 return true;
}
export function expectation(op,actor,scenario){
 const signed=actor.role!=='guest'&&(actor.role==='admin'||actor.emailType==='university'||!['expired','revoked'].includes(actor.state));
 const staff=signed&&(['staff','head','admin'].includes(actor.role))&&(actor.role==='admin'||!['inactive','profileExpired'].includes(actor.state));
 const head=staff&&['head','admin'].includes(actor.role);
 const annual=staff&&actor.state!=='wrongYear';
 const other=scenario==='other-owner';
 let allowed=({signedIn:signed,staff,head,annualBorrow:annual,annualBudget:annual,annualHead:head,bookingOwner:signed&&(!other||staff),borrowReader:signed&&(!other||staff),profileOwner:signed&&!other})[op.policy];
 if(other&&['booking-create','borrow-create','staff-application','representative-apply'].includes(op.id))allowed=false;
 let reason=allowed?'บัญชีมีสิทธิ์สำหรับการดำเนินการนี้':!signed?'บัญชีไม่ได้เข้าสู่ระบบ หรือสิทธิ์เข้าใช้งานไม่อยู่ในช่วงที่อนุญาต':other?'บัญชีนี้ไม่มีสิทธิ์ดำเนินการแทนเจ้าของรายการ':actor.state==='wrongYear'?'ไม่มีสิทธิ์รายปีสำหรับปี 2569':!staff?'ไม่มีตำแหน่งเจ้าหน้าที่ที่ใช้งานได้':'ต้องมีสิทธิ์หัวหน้าหรือสิทธิ์รายปีที่ตรงกับงาน';
 if(['runtime-paused','cohort-paused'].includes(scenario)&&op.method!=='read'){allowed=false;reason='ระบบหรือหมวดงานพักการเขียนข้อมูลไว้';}
 if(['forged-audit','missing-audit'].includes(scenario)){allowed=false;reason=scenario==='forged-audit'?'ผู้บันทึกประวัติต้องตรงกับบัญชีที่ทำรายการ':'การจองและประวัติต้องบันทึกใน commit เดียวกัน';}
 return {allowed:!!allowed,httpStatus:allowed?200:403,reason};
}
