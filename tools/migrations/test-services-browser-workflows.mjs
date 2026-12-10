import assert from 'node:assert/strict';
import {expect} from '@playwright/test';
export async function testServiceBrowser({page,db,navigate}){
 const checks={};
 await db.doc('services/rooms/catalog/room-test').set({name:'ห้องทดสอบย้ายข้อมูล',bookingAccess:'public'});
 await navigate('meeting-room-booking');
 await expect(page.locator('section[data-page="meeting-room-booking"]')).toHaveClass(/active/);
 await page.locator('#meetingRoomName').selectOption('room-test');
 const date=new Date(Date.now()+3*86400000).toISOString().slice(0,10);
 for(const [id,value] of Object.entries({meetingDate:date,meetingStartTime:'10:00',meetingEndTime:'11:00',meetingPurpose:'ทดสอบเส้นทางใหม่'}))await page.locator('#'+id).fill(value);
 await page.waitForFunction(()=>document.getElementById('meetingRoomBookingState')?.hidden===true);
 await page.locator('#meetingRoomBookingForm button[type="submit"]').click();
 await expect.poll(async()=>(await db.collection('services/rooms/bookings').get()).size).toBe(1);
 assert.equal((await db.collection('meetingRoomBookings').get()).size,0);
 checks.roomUiSubmit=true;
 const calendar=await page.context().browser().newPage();const calendarErrors=[];
 calendar.on('pageerror',error=>calendarErrors.push(error.message));
 try{
  await calendar.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():(calendarErrors.push('External request'),route.abort()));
  await calendar.goto('http://127.0.0.1:4293/meeting-room-calendar.html');
  await calendar.locator('#meetingPublicCalendarDateJump').fill(date);
  await calendar.locator('#meetingPublicCalendarDateJump').press('Tab');
  await expect(calendar.locator('#meetingPublicCalendar')).toContainText('ห้องทดสอบย้ายข้อมูล');
  await expect(calendar.locator('#meetingPublicCalendar')).toContainText('10:00');
  assert.deepEqual(calendarErrors,[]);checks.publicCalendar=true;
 }finally{await calendar.close();}
 await navigate('borrow-assets');
 await expect(page.locator('section[data-page="borrow-assets"]')).toHaveClass(/active/);
 await page.locator('#borrowProjectName').selectOption('__other__');
 await page.locator('#borrowProjectNameOther').fill('หน่วยงานจำลอง');
 await page.locator('#borrowProjectDeptOther').fill('ฝ่ายทดสอบ');
 await page.locator('#borrowProjectDetail').fill('ทดสอบการยืมบนเส้นทางใหม่');
 await page.locator('#borrowAssetCode-1').fill('A001');
 await page.locator('#borrowAssetCode-1').press('Tab');
 await page.locator('#borrowAssetQty-1').fill('1');
 const pickup=new Date(Date.now()+7*86400000);while(pickup.getUTCDay()!==1)pickup.setUTCDate(pickup.getUTCDate()+1);
 await page.locator('#borrowPickupDate').fill(pickup.toISOString().slice(0,10));
 await page.locator('#borrowReturnDate').fill(new Date(pickup.getTime()+86400000).toISOString().slice(0,10));
 await page.locator('#borrowRequestSubmitBtn').click();
 await expect.poll(async()=>(await db.collection('services/borrowing/requests').get()).size).toBe(1);
 assert.equal((await db.collection('borrowAssetRequests').get()).size,0);
 assert.equal((await db.collection('services/borrowing/counters').get()).size,1);
 checks.borrowUiSubmitAndCounter=true;
 // The chair uses the same production ballot API as the meeting screen.
 await page.evaluate(async()=>{const a=window.sgcuAuth;await a.signOut(a.auth);await a.signInWithEmailAndPassword(a.auth,'6830000221@student.chula.ac.th','Rehearsal-only-4931');});
 await page.waitForFunction(()=>window.sgcuAuth.auth.currentUser?.uid==='head');
 await page.waitForFunction(()=>window.sgcuCurrentUserHasStaffAccess===true&&window.sgcuLoginProfileState?.isComplete&&!window.sgcuLoginProfileState?.isLoading);
 await navigate('login');await page.locator('#staffModeToggle [data-staff-mode="staff"]').click();
 await page.waitForFunction(()=>staffViewMode==='staff'&&isNavPageVisible('borrow-assets-staff'));
 await navigate('borrow-assets-staff');
 const request=(await db.collection('services/borrowing/requests').get()).docs[0];
 const status=page.locator('[data-role="borrow-status-select"][data-id="'+request.id+'"]:visible');
 for(const value of ['approved','received','returned']){
  await status.selectOption(value);await expect.poll(async()=>(await request.ref.get()).data().status).toBe(value);
  const stock=(await db.collection('services/borrowing/stockReservations').get()).docs;
  assert.equal(stock.length,1);assert.equal(stock[0].data().reserved,value==='returned'?0:1);
 }
 assert.equal((await db.collection('borrowAssetStockReservations').get()).size,0);
 checks.borrowStaffLifecycleAndStock=true;
 const ids=await page.evaluate(async()=>{const b=window.sgcuBudgetBallots;const meetingId=await b.createMeeting('ย้ายข้อมูลการประชุม',{academicYear:'2569',budgetRoundId:'round69'});const pollId=await b.open({meetingId,academicYear:'2569',title:'ลงคะแนนทดสอบ',kind:'satisfaction',summary:'ทดสอบ',options:[{id:'yes',label:'เห็นชอบ'},{id:'no',label:'ไม่เห็นชอบ'}],voters:[{code:'SGCU-01.00',email:'6830000021@student.chula.ac.th',name:'องค์กรทดสอบ'}]});return {meetingId,pollId};});
 assert.equal((await db.doc('services/budget/meetings/'+ids.meetingId).get()).data().currentPollId,ids.pollId);
 // Standalone voter page must load the same layout as the full site.
 const voter=await page.context().browser().newPage();
 try{
  await voter.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await voter.goto('http://127.0.0.1:4293/budget-meeting-vote.html?meeting='+ids.meetingId+'&meetingEmulator=1');
  await voter.locator('#emulator-login [name="email"]').fill('6830000021@student.chula.ac.th');
  await voter.locator('#emulator-login [name="password"]').fill('Rehearsal-only-4931');
  await voter.locator('#emulator-login button').click();
  await expect(voter.locator('#ballot-content')).toContainText('ลงคะแนนทดสอบ');
  await voter.evaluate(async id=>{await window.sgcuBudgetBallots.vote(id,'SGCU-01.00',['yes']);},ids.pollId);
  await assert.rejects(voter.evaluate(id=>window.sgcuBudgetBallots.vote(id,'SGCU-01.00',['no']),ids.pollId));
  checks.standaloneVoter=true;checks.duplicateBallotDenied=true;
 }finally{await voter.close();}
 const ballots=await page.evaluate(async({pollId,meetingId})=>{const b=window.sgcuBudgetBallots;const result=await b.close(pollId);await b.finishMeeting(meetingId);return result;},ids);
 assert.deepEqual(ballots,[['yes']]);assert.equal((await db.doc('services/budget/meetings/'+ids.meetingId).get()).data().status,'closed');
 for(const root of ['budgetMeetings','budgetMeetingPolls','budgetApprovalRequests'])assert.equal((await db.collection(root).get()).size,0);
 checks.chairOpenCloseAndTally=true;
 return checks;
}
