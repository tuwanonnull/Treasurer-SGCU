import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch();
const testYear=process.env.TEST_ACADEMIC_YEAR||'2587';
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[],external=[],actions=[];
 page.setDefaultTimeout(8000);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{
  if(r.url().startsWith('http')&&new URL(r.url()).hostname!=='127.0.0.1')external.push(r.url());
  if(r.url().endsWith('/preview-api/academic-years'))actions.push(r.postDataJSON().action);
 });
 const chooseYear=async value=>{const input=page.locator('#documentSignerAcademicYear');await input.fill(value);await input.press('Enter');};
 await page.goto((process.env.PREVIEW_URL||'http://127.0.0.1:4300')+'/?previewDocuments=1#project-live-staff');
 await expect(page.locator('#documentSignerViceRectorName_prefix')).toBeEnabled();
 await expect(page.locator('#documentSignerReload')).toBeHidden();
 await expect(page.locator('#academicYearPanel,[data-page="academic-years-staff"]')).toHaveCount(0);
 await expect(page.locator('#documentSignerSettingsForm')).toHaveCount(1);
 await chooseYear(testYear);await expect(page.locator('#documentSignerSettingsMessage')).toContainText(`ยังไม่มีผู้ลงนามของปี ${testYear}`);
 for(const [id,name,prefix] of [['documentSignerViceRectorName','รองทดสอบ','รศ. ดร.'],['documentSignerPresidentName','นายกทดสอบ','นาย'],['documentSignerTreasurerName','เหรัญญิกทดสอบ','']]){
  await page.locator('#'+id+'_prefix').fill(prefix);await page.locator('#'+id+'_firstName').fill(name);await page.locator('#'+id+'_lastName').fill('ตัวอย่าง');
 }
 await expect(page.locator('#documentSignerViceRectorName_preview')).toHaveText('รศ. ดร.รองทดสอบ ตัวอย่าง');
 await expect(page.locator('#documentSignerTreasurerName_preview')).toHaveText('เหรัญญิกทดสอบ ตัวอย่าง');
 await page.locator('#documentSignerTreasurerPhone').fill('0812345678');
 await page.locator('#documentSignerSaveBtn').click();await expect(page.locator('#documentSignerSettingsMessage')).toContainText(`บันทึกผู้ลงนามปี ${testYear} แล้ว`);
 await page.reload();await chooseYear(testYear);await expect(page.locator('#documentSignerViceRectorName_prefix')).toHaveValue('รศ. ดร.');
 await chooseYear('2568');await expect(page.locator('#documentSignerTreasurerName_firstName')).toHaveValue('');
 await chooseYear(testYear);await expect(page.locator('#documentSignerTreasurerName_firstName')).toHaveValue('เหรัญญิกทดสอบ');
 await page.locator('#documentSignerTreasurerName_firstName').fill('ข้อมูลที่ยังไม่บันทึก');
 page.once('dialog',d=>d.dismiss());await chooseYear('2568');
 await expect(page.locator('#documentSignerAcademicYear')).toHaveValue(testYear);await expect(page.locator('#documentSignerTreasurerName_firstName')).toHaveValue('ข้อมูลที่ยังไม่บันทึก');
 page.once('dialog',d=>d.accept());await chooseYear('2568');await expect(page.locator('#documentSignerTreasurerName_firstName')).toHaveValue('');
 await chooseYear(testYear);await expect(page.locator('#documentSignerSaveBtn')).toBeDisabled();
 await page.locator('#previewSettings summary').click();await page.locator('#previewIdentity').selectOption('head');
 await expect(page.locator('#documentSignerSettingsMessage')).toContainText('ดูได้อย่างเดียว');await expect(page.locator('#documentSignerSaveBtn')).toBeDisabled();
 await chooseYear('2569');await expect(page.locator('#documentSignerTreasurerName_firstName')).toBeEnabled();
 await page.locator('#previewIdentity').selectOption('backup');await expect(page.locator('#documentSignerTreasurerName_prefix')).toBeDisabled();
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert(actions.includes('saveSigners'));assert(actions.every(a=>['getSigners','saveSigners'].includes(a)));
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('Combined prefix and typed year: persistence, optional prefix, typed year, draft cancellation, permissions and mobile passed.');
}finally{await browser.close();}
