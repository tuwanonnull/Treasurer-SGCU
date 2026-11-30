import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const source=await fs.readFile(new URL('../../web/js/features/staff/app.staff-management-layout.js',import.meta.url),'utf8');
const start=source.indexOf(" form.addEventListener('input',");
const end=source.indexOf('\n new MutationObserver',start);
assert.ok(start>0&&end>start);
const listeners={};const divisionName={};const select={value:'02'};let syncs=0;
const context={form:{addEventListener:(type,handler)=>{listeners[type]=handler}},divisionName,scheduleForm:()=>{syncs++;select.value=''}};
vm.runInNewContext(source.slice(start,end),context);
listeners.input({target:select});
await Promise.resolve();
assert.equal(select.value,'02','native input must not overwrite the selection before change');
assert.equal(syncs,0);
const savedValue=select.value;listeners.change({target:select});assert.equal(savedValue,'02');assert.equal(syncs,1);
listeners.input({target:divisionName});assert.equal(syncs,2,'typing a new division name still updates preview');
console.log('Staff position form: dropdown selection survives input/change boundary; name inputs still sync.');

const parts = new URL('../../web/js/features/staff/app.staff-access.parts/', import.meta.url);
const policy = await fs.readFile(new URL('access-and-position-policy.js.inc', parts), 'utf8');
const forms = await fs.readFile(new URL('position-catalog-forms.js.inc', parts), 'utf8');
const extract = (text, name) => {
 const start = text.indexOf(`  const ${name} =`);
 assert.ok(start >= 0);
 return text.slice(start, text.indexOf('\n  };', start) + 5);
};
const box = {innerHTML:''};
const permissions = vm.createContext({
 positionAllowedPagesEl:box,
 STAFF_PAGE_OPTIONS:[{id:'dashboard-staff',label:'Overview'},{id:'system-data-staff',label:'System'}],
 flattenAllowedPageValues:pages=>Array.isArray(pages)?pages:[],
 normalizeAllowedPageId:id=>id,
 isKnownStaffPage:id=>['login','dashboard-staff','system-data-staff'].includes(id),
 toSafeText:value=>value
});
vm.runInContext([
 extract(policy,'normalizeConfiguredAllowedPages'),
 extract(policy,'normalizePositionFormAllowedPages'),
 extract(forms,'renderPositionAllowedPageOptions')
].join('\n'),permissions);
for (const division of ['00','01','05','09','99','']) {
 vm.runInContext(`renderPositionAllowedPageOptions([], '${division}')`,permissions);
 assert.doesNotMatch(box.innerHTML,/\bchecked\b/,`Division ${division} must start with no selected pages`);
}
vm.runInContext("renderPositionAllowedPageOptions(['system-data-staff'], '00')",permissions);
assert.equal((box.innerHTML.match(/\bchecked\b/g)||[]).length,1,'Editing retains only saved pages');
assert.match(box.innerHTML,/value="system-data-staff"\s+checked/);
assert.equal(vm.runInContext("JSON.stringify(normalizePositionFormAllowedPages([]))",permissions),'["login"]','Saving no pages must not restore division defaults');
assert.equal(vm.runInContext("JSON.stringify(normalizePositionFormAllowedPages(['system-data-staff']))",permissions),'["system-data-staff"]');
const actions = await fs.readFile(new URL('staff-application-actions.js.inc',parts),'utf8');
assert.match(actions,/normalizePositionFormAllowedPages\(readSelectedPositionAllowedPages\(\)\)/);
assert.match(actions,/normalizePositionFormAllowedPages\(nextData.allowedPages\)/);
console.log('Staff position permissions: blank defaults for all divisions, saved selections, and account-only empty saves passed.');
