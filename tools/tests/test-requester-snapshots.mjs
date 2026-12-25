import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {readScriptSource} from '../lib/source-includes.mjs';
const helpers = await readFile('web/js/core/app.requester-snapshot.js.inc','utf8');
const meeting = await readScriptSource('web/js/features/booking/app.meeting-room-booking.js');
const borrow = await readScriptSource('web/js/features/borrow/app.borrow-assets.js');
let admin = true;
const user = {uid:'admin-uid',email:'admin@example.com'};
const profile = {profileType:'student',firstName:'Original',lastName:'Name',nickname:'A',phone:'0812345678',lineId:'',studentId:'6534324223',faculty:'Faculty',year:'4'};
const context = vm.createContext({window:{sgcuSystemAdminAccess:{isAdmin:()=>admin},sgcuAuth:{auth:{currentUser:user}}},profile,user,
  timestampToMillis:v=>v || 0, deriveBorrowStudentYearFromId:()=> '99', normalizeRequestStatus:v=>v,normalizeDeletedFlag:v=>!!v,
  BORROW_REQUEST_COLLECTION:'requests', normalizeAccountEmail:v=>v,
  normalizeStatus:v=>v,isNoShowReason:()=>false,normalizeRoomDisplay:()=> 'Room',normalizeRoomBookingAccess:v=>v,
  DEFAULT_PROJECT_MODE:'general',toDateTime:(d,t)=>new Date(`${d}T${t}:00Z`)});
const run = code => vm.runInContext(code,context);
run(helpers);
run('globalThis.snapshot = requesterSnapshots.build(profile,user); globalThis.publicSnapshot = requesterSnapshots.build(profile,user,{publicBooking:true});');
assert.equal(context.snapshot.profileType,'admin');
assert.equal(Object.hasOwn(context.snapshot,'studentId'),false);
assert.equal(Object.hasOwn(context.publicSnapshot,'uid'),false);
assert.equal(Object.hasOwn(context.publicSnapshot,'nickname'),false);
assert.equal(Object.hasOwn(context.publicSnapshot,'faculty'),false);
admin = false;
profile.firstName = 'Changed';
profile.phone = '0899999999';
assert.equal(run('requesterSnapshots.read(snapshot).firstName'),'Original');
assert.equal(run('requesterSnapshots.read(snapshot).phone'),'0812345678');
assert.equal(run('requesterSnapshots.read(snapshot).profileType'),'admin');
assert.notEqual(run('requesterSnapshots.build({...profile,profileType:"admin"},user).profileType'),'admin');
context.student = {uid:'student',email:'6534324223@student.chula.ac.th'};
run('globalThis.studentSnapshot = requesterSnapshots.build(profile,student);');
assert.equal(context.studentSnapshot.studentId,profile.studentId);
assert.equal(context.studentSnapshot.year,'4');
// Use production mapping functions, including legacy fallbacks.
const section = (source,start,end) => source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
run(section(borrow,'  const normalizeBorrowRequest =','  let borrowRequestsPage'));
context.request = {requesterSnapshot:context.snapshot,firstName:'Flat changed',studentId:'stale',faculty:'stale',year:'9',createdAt:1};
run('globalThis.mappedBorrow = normalizeBorrowRequest("id",request);');
assert.equal(context.mappedBorrow.firstName,'Original');
assert.equal(context.mappedBorrow.studentId,'');
assert.equal(context.mappedBorrow.faculty,'');
assert.equal(context.mappedBorrow.requesterSnapshot.profileType,'admin');
assert.equal(run('normalizeBorrowRequest("id",{requesterSnapshot:studentSnapshot,createdAt:1}).year'),'4');
assert.equal(run('normalizeBorrowRequest("id",{firstName:"Legacy",createdAt:1}).firstName'),'Legacy');
assert.equal(run('normalizeBorrowRequest("id",{firstName:"Legacy",createdAt:1}).requesterSnapshot'),null);
run(section(meeting,'  const normalizeRequesterProfileType =','  const getRequesterYearAtBooking ='));
run(section(meeting,'  const deriveRequesterProfileType =','  const isNoShowReason ='));
run(section(meeting,'  const mapSnapshotDoc =','  const sortBookings ='));
context.doc = {id:'booking',data:()=>({requesterSnapshot:context.publicSnapshot,requester:'Flat changed',requesterProfileType:'student',contactPhone:'new phone'})};
run('globalThis.mappedMeeting = mapSnapshotDoc(doc);');
assert.equal(context.mappedMeeting.requester,'Original Name');
assert.equal(context.mappedMeeting.contactPhone,'0812345678');
assert.equal(run('formatRequesterDisplay(mappedMeeting)'),'Original Name (แอดมิน)');
assert.equal(run('deriveRequesterProfileType({requesterEmail:"6534324223@student.chula.ac.th"})'),'');
assert.equal(run('formatRequesterDisplay({requester:"Legacy"})'),'Legacy');
assert.equal(run('deriveRequesterProfileType({requesterProfileType:"affairs"})'),'affairs');
run(section(meeting,'  const buildStorageBooking =','  const hasOverlap ='));
assert.equal(run('buildStorageBooking(mappedMeeting).requesterSnapshot.profileType'),'admin');
assert.equal(run('Object.hasOwn(buildStorageBooking({requester:"Legacy"}),"requesterSnapshot")'),false);
// Exercise the actual booking submit path with an admin profile lacking student fields.
admin = true;
const tomorrow = new Date(Date.now()+86400000).toISOString().slice(0,10);
let saved, message;
Object.assign(context,{
  roomSelect:{value:'room'},dateInput:{value:tomorrow},startTimeInput:{value:'10:00'},endTimeInput:{value:'11:00'},purposeInput:{value:'Meeting'},
  getMeetingProfileForSubmit:async()=>({firstName:'Admin',lastName:'User',phone:'0812345678',lineId:'',profileType:'admin'}),
  readCurrentUserEmail:()=>user.email,document:{getElementById:()=>null},getRoomBookingAccess:()=> 'all',
  roomsLoaded:true,bookingsLoaded:true,roomsLoadFailed:false,bookingsLoadFailed:false,isStaffUser:()=>true,
  setMessage:v=>{message=v;},clearProjectFeedback(){},getNoShowRestriction:()=>({restricted:false}),hasOverlap:()=>false,bookings:[],hasFirestore:true,
  BOOKING_COLLECTION_NAME:'bookings',firestore:{db:{},collection:()=>({}),doc:()=>({id:'new'}),serverTimestamp:()=> 'timestamp',addDoc:async(_,data)=>{saved=data;return {id:'new'};}},
  writeAuditLog:async()=>{},pickBookingAuditFields:v=>v,form:{reset(){}},setTimeout(){},
});
context.window.sgcuAuditLog = {mutate: async ({data}) => { saved=data; }};
run(section(meeting,'  const submitBooking =','  const cancelOwnBooking ='));
await run('submitBooking()');
assert.match(message,/เรียบร้อย/);
assert.equal(saved.requesterSnapshot.profileType,'admin');
assert.equal(saved.requesterSnapshot.firstName,'Admin');
assert.equal(saved.requesterProfileType,'admin');
assert.equal(Object.hasOwn(saved.requesterSnapshot,'studentId'),false);
console.log('Requester snapshots: admin submissions, historical identity after revocation, student year, legacy records and public-field minimization passed.');

// Staff and public calendar use the same historical identity, including after revocation.
for (const file of ['app.meeting-room-staff.js','app.meeting-room-calendar-public.js']) {
  const source = await readScriptSource(`web/js/features/booking/${file}`);
  const ctx = vm.createContext({window:{},normalizeStatus:v=>v,isNoShowReason:()=>false,normalizeRoomDisplay:()=> 'Room',normalizeRoomBookingAccess:v=>v,
    doc:context.doc,renderCalendar(){},activeDayDate:null});
  vm.runInContext(helpers,ctx);
  const extract = name => {
    const start = source.indexOf(`  const ${name} =`);
    const end = source.indexOf('\n  };',start)+5;
    return source.slice(start,end);
  };
  for (const name of ['normalizeRequesterProfileType','getRequesterProfileTypeLabel','deriveRequesterProfileType','formatRequesterDisplay']) vm.runInContext(extract(name),ctx);
  if (file.includes('-staff')) {
    vm.runInContext(extract('mapSnapshotDoc')+'\nglobalThis.item = mapSnapshotDoc(doc);',ctx);
  } else {
    const start = source.indexOf('    const handleSnapshot =');
    const end = source.indexOf('    const loadFallback =',start);
    vm.runInContext('let bookings=[], bookingsReady=false; const version=1, bookingRequestVersion=1;\n'+source.slice(start,end)+'\nhandleSnapshot({docs:[doc]});globalThis.item=bookings[0];',ctx);
  }
  assert.equal(vm.runInContext('formatRequesterDisplay(item)',ctx),'Original Name (แอดมิน)');
  assert.equal(vm.runInContext('deriveRequesterProfileType({requesterEmail:"user@chula.ac.th"})',ctx),'');
}
console.log('Meeting staff and public calendar preserve snapshot labels and leave legacy type unknown.');

admin = false;
context.alumni = {uid:'alumni', email:' 6534324223@ALUMNI.CHULA.AC.TH '};
run('globalThis.alumniSnapshot = requesterSnapshots.build(profile,alumni);');
assert.equal(context.alumniSnapshot.profileType,'student');
assert.equal(context.alumniSnapshot.isAlumni,true);
assert.equal(run('requesterSnapshots.label(alumniSnapshot.profileType, requesterSnapshots.read(alumniSnapshot))'),'นิสิตเก่า');
assert.equal(run('requesterSnapshots.build(profile,alumni,{publicBooking:true}).isAlumni'),true);
assert.equal(run('requesterSnapshots.label("student",{year:"นิสิตเก่า",email:alumni.email})'),'นิสิต','Do not relabel legacy requests');
assert.equal(run('requesterSnapshots.build({...profile,year:"นิสิตเก่า"},student).isAlumni'),false,'Do not infer alumni from year or old student ID');
assert.equal(run('requesterSnapshots.build(profile,{email:"6534324223@alumni.chula.ac.th.evil.com"}).isAlumni'),false);
context.doc = {id:'alumni-booking',data:()=>({requesterSnapshot:context.alumniSnapshot})};
run('globalThis.alumniBooking=mapSnapshotDoc(doc);');
assert.match(run('formatRequesterDisplay(alumniBooking)'),/\(นิสิตเก่า\)$/);
assert.equal(run('normalizeBorrowRequest("alumni",{requesterSnapshot:alumniSnapshot}).requesterSnapshot.isAlumni'),true);
admin = true;
assert.equal(run('requesterSnapshots.build(profile,alumni).profileType'),'admin');
assert.equal(run('requesterSnapshots.label("admin",alumniSnapshot)'),'แอดมิน');
console.log('Alumni labels: exact email domain, student type retained, snapshot persistence, legacy labels unchanged and admin precedence passed.');
