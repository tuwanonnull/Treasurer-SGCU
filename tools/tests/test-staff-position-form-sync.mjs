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

// Run the actual application renderer with selects that reset on option replacement.
const makeSelect = () => ({
 value: '', html: '',
 set innerHTML(html) { this.html = html; this.value = ''; },
 get innerHTML() { return this.html; }
});
const affairsName = 'เจ้าหน้าที่สำนักบริหารกิจการนิสิต';
let admin = false;
const application = vm.createContext({
 window: { currentUserProfileType: 'student', sgcuSystemAdminAccess: { isAdmin: email => admin && email === 'user@example.com' } },
 getCurrentAuthEmail: () => 'user@example.com', normalizeAccountEmail: value => value,
 readLoginProfiles: () => ({}), normalizeCode2: value => String(value || ''),
 normalizePositionText: value => String(value || '').trim(), toSafeText: value => value,
 divisionCodeLabel: code => code === '09' ? affairsName : 'บริหารและพัฒนางบประมาณ',
 levelCodeLabel: () => 'ผู้ช่วยฝ่าย',
 currentPositionCatalog: [
  { name: 'ผู้ช่วยฝ่ายบริหารและพัฒนางบประมาณ', divisionCodeYY: '02', levelCodeZZ: '04' },
  { name: affairsName, divisionCodeYY: '09', levelCodeZZ: '04' }
 ],
 DEFAULT_POSITION_OPTIONS: [], appProfileHintEl: {}, appDivisionLabelEl: {}, appLevelLabelEl: {},
 appStudentFieldsEl: {}, appResolvedPositionEl: {}, appPositionEl: {},
 appDivisionEl: makeSelect(), appLevelEl: makeSelect()
});
vm.runInContext(extract(forms, 'renderApplicationPositionSelect') + '\nglobalThis.render = renderApplicationPositionSelect;', application);
application.render();
assert.doesNotMatch(application.appDivisionEl.innerHTML, /value="09"/, 'Ordinary student accounts do not see affairs positions');
admin = true;
application.render();
assert.match(application.appDivisionEl.innerHTML, /value="09"/, 'Administrators can select affairs positions');
application.appDivisionEl.value = '09';
application.render();
assert.ok(application.appLevelEl.innerHTML.includes(`value="04">${affairsName}</option>`));
application.appLevelEl.value = '04';
application.render();
assert.equal(application.appPositionEl.value, affairsName, 'The submitted position matches the administrator selection');
assert.equal(application.appResolvedPositionEl.value, affairsName);
admin = false;
application.render();
assert.equal(application.appPositionEl.value, '', 'An unavailable selection is cleared when admin access is removed');
application.window.currentUserProfileType = 'affairs';
application.render();
assert.equal(application.appPositionEl.value, affairsName, 'Affairs accounts retain their existing position');
assert.equal(application.appDivisionEl.value, '09');
assert.equal(application.appLevelEl.value, '04');
console.log('Staff application positions: admin visibility, selection, ordinary student filtering, and affairs accounts passed.');
