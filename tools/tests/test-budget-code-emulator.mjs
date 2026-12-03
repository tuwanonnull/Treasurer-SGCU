import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {ORIGIN,PORTS,PROJECT,LOCAL} from '../emulator/budget-codes/shared.mjs';
import {requests} from '../emulator/budget-codes/seed.mjs';
const browser=await chromium.launch();
const errors=[],external=[],results=[];
const allowed=new Set([String(PORTS.web),String(PORTS.auth),String(PORTS.firestore)]);
async function pageFor(actor='a',context=null) {
  const page=await (context || await browser.newContext()).newPage();
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(['127.0.0.1','localhost'].includes(url.hostname)&&allowed.has(url.port))return route.continue();
    external.push(url.origin);return route.abort();
  });
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${ORIGIN}/?actor=${actor}#budget-approval-staff`);
  await page.waitForFunction(()=>window.__budgetTest?.ready,{},{timeout:30000}).catch(error=>{throw Error(`Page bootstrap failed: ${errors.join('; ')}`);});
  await page.waitForFunction(()=>document.getElementById('budgetStaffRequestsBody').getAttribute('aria-busy')==='false'&&!document.querySelector('[data-page="budget-approval-staff"]').classList.contains('is-budget-loading'),{},{timeout:30000});
  assert.equal(await page.evaluate(()=>window.sgcuFirestore.db.app.options.projectId),PROJECT);
  return page;
}
async function reset(mode) {
  const response=await fetch(`${ORIGIN}/reset`,{method:'POST',headers:{Origin:ORIGIN,'X-Budget-Test':'local','Content-Type':'application/json'},body:JSON.stringify({mode})});
  assert.equal(response.status,200);return response.json();
}
async function finishRun(page) {
  for(let i=0;i<6;i++) {
    await page.waitForFunction(()=>!document.getElementById('budgetRunProjectCodeBtn').disabled || !document.getElementById('budgetCodePreview').hidden,{},{timeout:120000});
    if(await page.locator('#budgetRunProjectCodeBtn').isEnabled())return page.locator('#budgetStaffActionMessage').innerText();
    const confirm=page.locator('#budgetCodePreviewConfirm');
    if(await confirm.isEnabled())await confirm.click();else await page.locator('#budgetCodePreviewClose').click();
  }
  throw Error('Preview did not settle');
}
async function run(page) {
  await page.locator('#budgetRunProjectCodeBtn').click();
  return finishRun(page);
}
const codes=rows=>Object.fromEntries(rows.map(row=>[row.id,row.projectCodeGenerated||'']));
try {
  if(process.argv.includes('--switch-large')) {
    const page = await pageFor();
    page.on('dialog', dialog => dialog.accept());
    await page.locator('[data-reset="large"]').click();
    await page.waitForFunction(()=>window.__budgetTest?.ready && document.querySelector('[data-reset="large"]').getAttribute('aria-pressed')==='true',{}, {timeout:120000});
    const all = await requests();
    assert.equal(all.length,1491);
    assert.equal(all.filter(row=>!row.id.startsWith('test-')).length,486);
    const visible = await page.evaluate(async()=>{
      const f=window.sgcuFirestore;
      return (await f.getDocsFromServer(f.query(f.collection(f.db,'budgetApprovalRequests'),f.orderBy('createdAt','desc'),f.limit(1000)))).docs.map(doc=>doc.id);
    });
    assert.ok(visible.some(id=>!id.startsWith('test-')));
    assert.ok(!visible.includes('test-large-1005'));
    await page.locator('#budgetRunProjectCodeBtn').click();
    await page.locator('#budgetCodePreview').waitFor({state:'visible',timeout:60000});
    assert.equal(await page.locator('#budgetCodePreviewRows tr').count(),3);
    await page.locator('#budgetCodePreviewClose').click();
    console.log('Large scenario: UI reset completed, 1491 requests including all 486 originals, preview finds 3 beyond display limit. No codes assigned.');
  } else if(process.argv.includes('--preview-modal')) {
    const page = await pageFor();
    if (process.argv.includes('--dark')) {
      await page.locator('#localThemeToggle').click();
      assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
      await page.locator('#localFaultControls summary').click();
      await page.screenshot({path:path.join(LOCAL,'dark-page.png'),fullPage:true});
    }
    await page.evaluate(() => {
      const f = window.sgcuFirestore, read = f.getDocsFromServer;
      f.getDocsFromServer = async (...args) => {
        const snapshot = await read(...args);
        if (args[0].id !== 'budgetApprovalRequests') return snapshot;
        return { docs: snapshot.docs.slice(0,16).map((doc,index) => ({ id: doc.id, data: () => ({ ...doc.data(), projectCodeGenerated: index < 12 ? '' : `TEST-99.${index}` }) })) };
      };
    });
    await page.locator('#budgetRunProjectCodeBtn').click();
    const modal = page.locator('#budgetCodePreview');
    await modal.waitFor({state:'visible'});
    assert.equal(await modal.getAttribute('role'),'dialog');
    assert.equal(await page.locator('#budgetCodePreviewRows tr').count(),12);
    if (process.argv.includes('--notice')) {
      await page.evaluate(() => {
        const f = window.sgcuFirestore, read = f.getDocsFromServer;
        f.getDocsFromServer = async (...args) => {
          const snapshot = await read(...args);
          if (args[0].id !== 'budgetApprovalRequests') return snapshot;
          return { docs: snapshot.docs.map(doc => ({ id: doc.id, data: () => ({ ...doc.data(), projectName: `${doc.data().projectName} (อัปเดต)` }) })) };
        };
        f.runTransaction = () => { throw new Error('Unexpected write in preview-only test'); };
      });
      await page.locator('#budgetCodePreviewConfirm').click();
      await page.locator('#budgetCodePreviewNotice').waitFor({state:'visible'});
      assert.match(await page.locator('#budgetCodePreviewNotice').innerText(), /พรีวิวมีการอัปเดต/);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'budgetCodePreviewNotice');
    }
    const type = page.locator('#budgetCodePreviewType');
    assert.ok(await type.locator('option').count()>1);
    await type.selectOption({index:1});
    assert.match(await page.locator('#budgetCodePreviewCount').innerText(), /พบ/);
    await page.locator('#budgetCodePreviewSearch').fill('no-matching-project');
    assert.match(await page.locator('#budgetCodePreviewRows').innerText(), /ไม่พบ/);
    await page.locator('#budgetCodePreviewSearch').fill('');
    await type.selectOption('');
    assert.equal(await page.locator('#budgetCodePreviewRows tr').count(),12);
    assert.equal(await page.locator('#budgetCodePreviewUnchanged tr').count(),4);
    await page.locator('#budgetCodePreviewUnchangedSummary').click();
    for (const width of [1440,768,390]) {
      await page.setViewportSize({width,height:900});
      await page.locator('#budgetCodePreview .budget-code-preview-modal-body').evaluate(el=>el.scrollTop=0);
      await page.locator('#budgetCodePreview .modal-dialog').screenshot({path:path.join(LOCAL,`code-modal-${width}.png`)});
      assert.equal(await modal.evaluate(el=>el.scrollWidth>el.clientWidth),false);
      assert.equal(await page.locator('#budgetCodePreview .budget-code-preview-scroll').first().evaluate(el=>el.scrollWidth>el.clientWidth),false,`Table overflow at ${width}`);
      assert.equal(await page.locator('#budgetCodePreviewUnchanged').evaluate(el=>el.closest('.budget-code-preview-scroll').scrollWidth>el.closest('.budget-code-preview-scroll').clientWidth),false);
      const box=await page.locator('#budgetCodePreviewConfirm').boundingBox();
      assert.ok(box.y>=0 && box.y+box.height<=900);
    }
    await page.locator('#budgetCodePreview .budget-code-preview-modal-body').evaluate(el=>el.scrollTop=el.scrollHeight);
    await page.locator('#budgetCodePreview .modal-dialog').screenshot({path:path.join(LOCAL,'code-modal-kept-mobile.png')});
    await page.keyboard.press('Escape');
    await modal.waitFor({state:'hidden'});
    await page.waitForFunction(()=>!document.getElementById('budgetRunProjectCodeBtn').disabled);
    await page.locator('#budgetRunProjectCodeBtn').click();
    await modal.waitFor({state:'visible'});
    await page.locator('#budgetCodePreviewClose').click();
    await modal.waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    console.log('Preview modal: desktop/mobile layout, visible confirmation, Escape, reopen and close passed. No writes.');
  } else if(process.argv.includes('--clear-preview')) {
    const page = await pageFor();
    if (process.argv.includes('--dark')) await page.locator('#localThemeToggle').click();
    // Read-only fixture for the dialog, even when the user has cleared the copy.
    await page.evaluate(() => {
      const f = window.sgcuFirestore;
      const read = f.getDocsFromServer;
      f.getDocsFromServer = async (...args) => {
        const snapshot = await read(...args);
        return { docs: snapshot.docs.map((doc, index) => ({ id: doc.id, data: () => ({ ...doc.data(), projectCodeGenerated: `TEST-01.${snapshot.docs.length - index}` }) })) };
      };
    });
    await page.locator('#budgetClearProjectCodeBtn').click();
    await page.locator('#budgetProjectCodeClearModal.show').waitFor();
    const shown = await page.locator('#budgetProjectCodeClearList code').allTextContents();
    assert.ok(shown.length > 5);
    assert.deepEqual(shown, [...shown].sort((a,b)=>a.localeCompare(b,'en',{numeric:true,sensitivity:'base'})));
    for (const width of [1440,390]) {
      await page.setViewportSize({width,height:900});
      const modal = page.locator('#budgetProjectCodeClearModal .modal-dialog');
      await modal.screenshot({path:path.join(LOCAL,`clear-preview-${width}.png`)});
      assert.equal(await modal.evaluate(el=>el.scrollWidth>el.clientWidth),false);
      assert.ok(await page.locator('#budgetProjectCodeClearConfirmBtn').isVisible());
    }
    await page.locator('#budgetProjectCodeClearCancelBtn').click();
    await page.evaluate(() => {
      window.__budgetTest.sourceError = true;
      const f = window.sgcuFirestore, read = f.getDocsFromServer;
      f.getDocsFromServer = async (...args) => {
        const snapshot = await read(...args);
        return { docs: snapshot.docs.map(doc => ({id: doc.id, data: () => ({...doc.data(), projectCodeGenerated: ''})})) };
      };
    });
    await page.locator('#budgetRunProjectCodeBtn').click();
    await page.waitForFunction(()=>document.getElementById('budgetStaffActionMessage').textContent.includes('บริการข้อมูลอ้างอิงไม่พร้อมใช้งานชั่วคราว'));
    assert.ok(!(await page.locator('#budgetStaffActionMessage').innerText()).includes('Fetch failed'));
    await page.locator('#budgetStaffActionMessage').screenshot({path:path.join(LOCAL,'code-source-error.png')});
    assert.deepEqual(errors,[]);
    console.log(`Clear preview: ${shown.length} codes sorted, desktop and mobile passed; no codes cleared.`);
  } else if(process.argv.includes('--clear-codes')) {
    await reset('candidates');
    let page=await pageFor();
    await page.setViewportSize({width:1440,height:1000});
    await page.locator('#budgetRunProjectCodeBtn').click();
    await page.locator('#budgetCodePreview').waitFor({state:'visible'});
    assert.equal(await page.locator('#budgetCodePreviewRows tr').count(),12);
    await page.locator('#budgetCodePreviewSearch').fill('ชมรมไอเซค');
    assert.equal(await page.locator('#budgetCodePreviewRows tr').count(),4);
    assert.match(await page.locator('#budgetCodePreviewConfirm').innerText(),/12/);
    await page.locator('#budgetCodePreviewSearch').fill('no-matching-project');
    assert.match(await page.locator('#budgetCodePreviewRows').innerText(),/ไม่พบรายการ/);
    await page.locator('#budgetCodePreviewSearch').fill('');
    await page.locator('#budgetCodePreview').screenshot({path:path.join(LOCAL,'table-preview-desktop.png')});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.locator('#budgetCodePreview').screenshot({path:path.join(LOCAL,'table-preview-mobile.png')});
    await page.locator('#budgetCodePreviewConfirm').click();await finishRun(page);
    const assigned=await requests();assert.equal(assigned.length,498);assert.ok(assigned.every(row=>row.projectCodeGenerated));
    const readCounters=()=>page.evaluate(async()=>{
      const f=window.sgcuFirestore;const snap=await f.getDocsFromServer(f.collection(f.db,'budgetApprovalSettings'));
      return Object.fromEntries(snap.docs.filter(doc=>doc.id.startsWith('project-code-counter:')).map(doc=>[doc.id,doc.data().lastSequence]));
    });
    const countersBefore=await readCounters();
    await page.setViewportSize({width:1440,height:1000});
    await page.locator('#budgetClearProjectCodeBtn').click();
    await page.locator('#budgetProjectCodeClearModal.show').waitFor();
    assert.match(await page.locator('#budgetProjectCodeClearCount').innerText(),/498/);
    await page.screenshot({path:path.join(LOCAL,'clear-code-confirmation.png'),fullPage:false});
    await page.locator('#budgetProjectCodeClearCancelBtn').click();
    assert.deepEqual(codes(await requests()),codes(assigned));
    await page.locator('#budgetClearProjectCodeBtn').click();
    await page.locator('#budgetProjectCodeClearConfirmBtn').click();
    await page.waitForFunction(()=>document.getElementById('budgetStaffActionMessage').textContent.includes('ยกเลิกรหัสโครงการสำเร็จ'),{},{timeout:240000});
    const cleared=await requests();
    assert.equal(cleared.length,498);assert.ok(cleared.every(row=>!row.projectCodeGenerated));
    assert.deepEqual(await readCounters(),countersBefore);
    assert.deepEqual(cleared.map(row=>[row.id,row.projectName,row.status]).sort(),assigned.map(row=>[row.id,row.projectName,row.status]).sort());
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    await page.close();
    // Restore an assigned copy so the user can try cancelling it themselves.
    await reset('candidates');page=await pageFor();await run(page);
    assert.ok((await requests()).every(row=>row.projectCodeGenerated));
    await page.close();
    const report={testedAt:new Date().toISOString(),project:PROJECT,productionWrites:0,cleared:498,requestsPreserved:498,countersPreserved:true,previewSearch:true,mobileLayout:true,preparedForUser:'498 assigned codes, ready to cancel'};
    await fs.writeFile(path.join(LOCAL,'clear-code-results.json'),JSON.stringify(report,null,2),{mode:0o600});
    console.log(JSON.stringify(report,null,2));
  } else if(process.argv.includes('--smoke')) {
    const page=await pageFor();
    const second=await pageFor('b',page.context());
    assert.equal(await page.evaluate(()=>window.sgcuAuth.auth.currentUser.email),'budget-a@chula.ac.th');
    assert.equal(await second.evaluate(()=>window.sgcuAuth.auth.currentUser.email),'budget-b@chula.ac.th');
    await second.close();
    console.log(JSON.stringify({ready:true,errors,external,summary:await page.locator('#localMeta').innerText()}));
    assert.equal(await page.locator('.test-dataset[aria-pressed=true]').count(),1);
    const loadedFonts=await page.evaluate(()=>Array.from(document.fonts).filter(font=>font.family==='Kanit'&&font.status==='loaded').map(font=>font.weight));
    assert.deepEqual(loadedFonts.sort(),['400','500','600']);
    for(const width of [1440,1280,768,390]) {
      await page.setViewportSize({width,height:900});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Overflow at ${width}`);
      assert.ok(await page.locator('.local-tools').evaluate(el=>el.getBoundingClientRect().width<=1200));
    }
    await page.setViewportSize({width:1440,height:900});
    await page.screenshot({path:path.join(LOCAL,'preview.png'),fullPage:false});
    await page.locator('#localFaultControls summary').click();
    await page.locator('#localSourceError').check();
    assert.equal(await page.evaluate(()=>window.__budgetTest.sourceError),true);
    await page.locator('#localSourceError').uncheck();
    await page.locator('#localFailAfter').fill('3');await page.locator('#localFailAfter').press('Tab');
    assert.equal(await page.evaluate(()=>window.__budgetTest.failAfter),3);
    await page.locator('#localFailAfter').fill('');await page.locator('#localFailAfter').press('Tab');
    assert.equal(await page.evaluate(()=>window.__budgetTest.failAfter),null);
    await page.locator('#localFaultControls summary').click();
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:path.join(LOCAL,'preview-mobile.png'),fullPage:false});
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  } else {
    await reset('baseline');
    const before=codes(await requests());
    let page=await pageFor();
    assert.match(await run(page),/ไม่มีรายการที่ต้องเติมรหัส/);
    assert.deepEqual(codes(await requests()),before);
    results.push({scenario:'baseline',passed:true,originalRequests:Object.keys(before).length});await page.close();

    await reset('candidates');page=await pageFor();
    const beforePreview=codes(await requests());
    await page.locator('#budgetRunProjectCodeBtn').click();
    await page.locator('#budgetCodePreview').waitFor({state:'visible'});
    assert.equal(await page.locator('#budgetCodePreviewRows tr').count(),12);
    assert.match(await page.locator('#budgetCodePreviewSummary').innerText(),/เพิ่ม 12 รายการ.*คงรหัสเดิม 486/);
    assert.deepEqual(codes(await requests()),beforePreview);
    await page.locator('#budgetCodePreviewClose').click();
    await page.waitForFunction(()=>!document.getElementById('budgetRunProjectCodeBtn').disabled);
    assert.deepEqual(codes(await requests()),beforePreview);
    await page.locator('#budgetRunProjectCodeBtn').click();
    await page.locator('#budgetCodePreview').waitFor({state:'visible'});
    const proposed=await page.locator('#budgetCodePreviewRows code').allTextContents();
    const first=proposed[0],prefix=first.slice(0,first.lastIndexOf('.'));
    await page.evaluate(async({prefix,first})=>{
      const f=window.sgcuFirestore;
      await f.setDoc(f.doc(f.db,'budgetApprovalSettings',`project-code-counter:2569:${encodeURIComponent(prefix)}`),{lastSequence:Number(first.split('.').at(-1))+5});
    },{prefix,first});
    await page.locator('#budgetCodePreviewConfirm').click();
    await page.waitForFunction(()=>!document.getElementById('budgetCodePreview').hidden&&document.getElementById('budgetCodePreviewNotice').textContent.includes('เปลี่ยน'));
    assert.deepEqual(codes(await requests()),beforePreview);
    const refreshed=await page.locator('#budgetCodePreviewRows code').allTextContents();assert.notDeepEqual(refreshed,proposed);
    await page.screenshot({path:path.join(LOCAL,'code-preview.png'),fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.locator('#budgetCodePreviewConfirm').click();
    await finishRun(page);
    assert.deepEqual((await requests()).filter(row=>row.id.startsWith('test-')).map(row=>row.projectCodeGenerated).sort(),refreshed.sort());
    results.push({scenario:'preview-cancel-reconfirm-exact-codes-mobile',passed:true,proposed:12});await page.close();

    await reset('candidates');
    const [a,b]=await Promise.all([pageFor('a'),pageFor('b')]);
    await Promise.all([run(a),run(b)]);
    const concurrent=await requests();
    const added=concurrent.filter(row=>row.id.startsWith('test-'));
    assert.equal(added.length,12);assert.ok(added.every(row=>row.projectCodeGenerated));
    const allCodes=concurrent.map(row=>row.projectCodeGenerated).filter(Boolean);
    assert.equal(new Set(allCodes).size,allCodes.length);
    assert.deepEqual(codes(concurrent.filter(row=>!row.id.startsWith('test-'))),before);
    const after=codes(concurrent);await run(a);assert.deepEqual(codes(await requests()),after);
    results.push({scenario:'concurrent-two-accounts-and-rerun',passed:true,assigned:12});await a.close();await b.close();

    await reset('large');page=await pageFor();
    assert.equal(await page.locator('#budgetStaffRequestsBody tr').count(),1000);
    const beforeLarge=await requests();
    const missing=beforeLarge.filter(row=>!row.projectCodeGenerated);
    assert.equal(missing.length,3);
    const message=await run(page);assert.match(message,/สำเร็จ 3 รายการ/);
    const afterLarge=await requests();assert.ok(afterLarge.every(row=>row.projectCodeGenerated));
    results.push({scenario:'beyond-display-limit',passed:true,total:afterLarge.length,assigned:3});await page.close();

    await reset('candidates');page=await pageFor();
    const beforeFailure=codes(await requests());
    await page.locator('#localFaultControls summary').click();
    await page.locator('#localSourceError').check();
    assert.match(await run(page),/ยังไม่ได้บันทึกรหัส/);
    assert.deepEqual(codes(await requests()),beforeFailure);
    results.push({scenario:'source-failure-no-writes',passed:true});await page.close();

    await reset('candidates');page=await pageFor();
    await page.locator('#localFaultControls summary').click();
    await page.locator('#localFailAfter').fill('3');await page.locator('#localFailAfter').press('Tab');
    assert.match(await run(page),/สำเร็จ 3 รายการ.*ไม่สำเร็จ 1 รายการ.*ยังไม่ได้ดำเนินการ 8 รายการ/);
    const partial=(await requests()).filter(row=>row.id.startsWith('test-')&&row.projectCodeGenerated);
    assert.equal(partial.length,3);
    await page.locator('#localFailAfter').fill('');await page.locator('#localFailAfter').press('Tab');
    assert.match(await run(page),/สำเร็จ 9 รายการ/);
    const finished=await requests();assert.deepEqual(codes(finished.filter(row=>partial.some(old=>old.id===row.id))),codes(partial));
    assert.ok(finished.filter(row=>row.id.startsWith('test-')).every(row=>row.projectCodeGenerated));
    results.push({scenario:'partial-failure-and-resume',passed:true,first:3,resumed:9});await page.close();
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    await reset('candidates');
    const report={testedAt:new Date().toISOString(),project:PROJECT,productionWrites:0,externalRequests:external,results};
    await fs.writeFile(path.join(LOCAL,'test-results.json'),JSON.stringify(report,null,2),{mode:0o600});
    console.log(JSON.stringify(report,null,2));
  }
}finally{await browser.close();}
