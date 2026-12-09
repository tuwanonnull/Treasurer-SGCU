import {chromium,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const source=await readFile('web/js/features/staff/app.staff-access.parts/account-review.js.inc','utf8');
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:4300/#staff-approval');
 await page.evaluate(source=>{
  new Function('source',`
   const window=globalThis,readCurrentUser=()=>({uid:'reviewer'}),isSuperStaff=()=>true;
   window.sgcuSystemAdminAccess={isAdmin:()=>true};
   const currentPendingApplications=[{id:'request',applicantUid:'owner',applicantEmail:'owner@example.com',applicantName:'ผู้สมัคร',status:'pending',academicYear:'',requestedPosition:'ผู้ช่วยเหรัญญิก'}];
   const currentApprovedHistory=[{id:'existing',applicantUid:'owner',applicantEmail:'owner@example.com',applicantName:'ผู้สมัคร',status:'approved',academicYear:'2568',approvedPosition:'สตาฟ',approvedPositionCode:'SGCU68.10.01.04-001'}];
   const readLoginProfiles=()=>({}),normalizeAccountEmail=email=>email,deriveAcademicProfile=()=>({}),getMeaningfulProfileValue=(...values)=>values.find(Boolean),getStaffApprovalPositionDivision=()=> '01',divisionCodeLabel=()=> 'ฝ่ายเหรัญญิก',firestore=null;
   const approvalMessageEl=document.getElementById('staffApprovalMessage');
   window.reviewCalls=[];window.reviewFail=false;
   const updateApplicationStatus=async(...args)=>{window.reviewCalls.push(['status',...args]);if(window.reviewFail){approvalMessageEl.textContent='ไม่มีสิทธิ์จัดการปีนี้';return false}return true};
   const revokeApprovedApplication=async(...args)=>{window.reviewCalls.push(['revoke',...args]);return true};
   const updateApprovedPosition=async(...args)=>{window.reviewCalls.push(['edit',...args]);return true};
   const deleteStaffApplication=async(...args)=>{window.reviewCalls.push(['delete',...args]);return true};
   eval(source+'; window.openProductionReview=()=>openStaffAccountReview(currentPendingApplications[0]);');
  `)(source);window.openProductionReview();
 },source);
 await expect(page.locator('#staffAccountReviewDialog')).toBeVisible();
 await expect(page.locator('#staffAccountReviewDialog .representative-person')).toHaveCount(2);
 await expect(page.locator('#staffAccountReviewDialog select')).toHaveCount(0);
 await page.locator('#staffAccountReviewApprove').click();await expect(page.locator('#staffAccountReviewFeedback')).toContainText('กรุณาระบุปี');
 await page.locator('#staffAccountReviewYear').fill('2569');await page.locator('#staffAccountReviewApprove').click();await page.locator('#staffAccountReviewBack').click();assert.equal(await page.evaluate(()=>reviewCalls.length),0);
 await page.locator('#staffAccountReviewYear').fill('2569');await page.locator('#staffAccountReviewPosition').fill('ตำแหน่งที่ตรวจแล้ว');await page.locator('#staffAccountReviewApprove').click();
 await page.evaluate(()=>reviewFail=true);await page.locator('#staffAccountReviewConfirm').click();await expect(page.locator('#staffAccountReviewFeedback')).toContainText('ไม่มีสิทธิ์');await expect(page.locator('#staffAccountReviewDialog')).toBeVisible();
 await page.evaluate(()=>reviewFail=false);await page.locator('#staffAccountReviewConfirm').click();await expect(page.locator('#staffAccountReviewDialog')).not.toBeVisible();
 const call=await page.evaluate(()=>reviewCalls.at(-1));assert.equal(call[1],'request');assert.equal(call[3].academicYear,'2569');assert.equal(call[3].position,'ตำแหน่งที่ตรวจแล้ว');
 await page.evaluate(()=>openProductionReview());await page.locator('#staffAccountReviewDialog [data-assignment-id="existing"]').click();await expect(page.locator('#staffAccountReviewYear')).toHaveValue('2568');
 await page.screenshot({path:'.local/system-admin-qa/staff-account-production-desktop.png'});
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'.local/system-admin-qa/staff-account-production-mobile.png'});
 assert(await page.locator('#staffAccountReviewDialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
 await page.locator('#staffAccountReviewRevoke').click();await page.locator('#staffAccountReviewConfirm').click();assert.deepEqual((await page.evaluate(()=>reviewCalls.at(-1))).slice(0,3),['revoke','existing','rejected']);
 assert.deepEqual(errors,[]);console.log('Production staff review: real view, multiple records, missing year, explicit ID/year/position, confirmation cancellation, server failure and mobile passed');
}finally{await browser.close()}
