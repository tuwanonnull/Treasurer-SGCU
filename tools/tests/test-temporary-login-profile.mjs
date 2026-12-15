import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const bootstrap = fs.readFileSync('web/js/integrations/app.firebase-bootstrap.js', 'utf8');
const source = fs.readFileSync('web/js/features/project/app.sorting-auth.js', 'utf8');
let access = { email: 'guest@example.com', active: true, startsAt: new Date(Date.now() - 10000), endsAt: new Date(Date.now() + 60000) };
let failRead = false;
const context = vm.createContext({
  console: { warn() {} }, Date, auth: { currentUser: null },
  ALLOWED_AUTH_EMAIL_DOMAIN: 'chula.ac.th', AUTH_EMAIL_EXCEPTIONS: new Set(['admin@example.com']),
  db: {}, AUTH_EMAIL_ACCESS_COLLECTION: 'authEmailAccess', doc: () => ({}),
  getDoc: async () => { if (failRead) throw Error('offline'); return { exists: () => !!access, data: () => access }; }
});
const run = code => vm.runInContext(code, context);
run(fs.readFileSync("web/js/core/app.student-id.js", "utf8"));
run(bootstrap.slice(bootstrap.indexOf('function normalizeAuthEmail('), bootstrap.indexOf('function getAuthEmailRequirementMessage(')));
assert.equal(run('getTemporaryAuthAccess("guest@example.com")'), null);
assert.equal(await run('isAllowedAuthEmailAsync("guest@example.com")'), true);
assert.equal(run('getTemporaryAuthAccess("guest@example.com").email'), access.email);
assert.equal(run('getTemporaryAuthAccess("another@example.com")'), null);
assert.equal(run('getTemporaryAuthAccess("admin@example.com")'), null);
context.currentUserProfileType = 'student';
context.auth = { currentUser: { email: access.email } };
context.window = { sgcuAuth: { getTemporaryAuthAccess: email => run(`getTemporaryAuthAccess(${JSON.stringify(email)})`) } };
context.deriveLoginProfileStudentMeta = () => ({ faculty: 'คณะ', year: '1' });
function addFunction(name) {
  const start = source.indexOf(`  function ${name}(`);
  const end = source.indexOf('\n  }', start) + 4;
  run(source.slice(start, end));
}
for (const name of ['resolveLoginProfileType', 'getStudentIdFromEmail', 'getLoginTemporaryAccess', 'normalizeLoginProfileAcademicFields', 'isLoginProfileComplete', 'hasSavedLoginProfileData', 'getLoginProfileType', 'applyLoginProfileTypeUI']) addFunction(name);
context.profile = { email: access.email, profileType: 'student', firstName: 'Guest', lastName: 'User', organization: 'วิทยากร', phone: '0812345678' };
assert.equal(run('isLoginProfileComplete(profile)'), true);
assert.equal(run('isLoginProfileComplete({...profile, organization: " "})'), false);
assert.equal(run('isLoginProfileComplete({...profile, phone: "bad"})'), false);
assert.equal(run('isLoginProfileComplete({...profile, firstName: ""})'), false);
assert.equal(run('hasSavedLoginProfileData(normalizeLoginProfileAcademicFields({email: profile.email}))'), false);
assert.equal(run('normalizeLoginProfileAcademicFields({...profile, studentId: "1234567890"}).studentId'), '');
assert.equal(run('isLoginProfileComplete({...profile, email: "student@chula.ac.th"})'), true);
assert.equal(run('isLoginProfileComplete({...profile, email: "staff@chula.ac.th", profileType: "affairs"})'), true);
const controls = new Map();
const control = id => {
  if (!controls.has(id)) controls.set(id, { value: '', style: {}, querySelector() { return control(id + '-child'); }, closest() { return control(id + '-parent'); }, toggleAttribute(key, value) { this[key] = value; }, classList: { toggle() {} }, removeAttribute(key) { delete this[key]; } });
  return controls.get(id);
};
context.document = { getElementById: control };
for (const name of ['StudentFields', 'ContactRow', 'Nickname', 'StudentId', 'Phone', 'PhoneLabel', 'LineId', 'LineIdLabel', 'StudentIdWarning', 'FacultyWarning', 'YearWarning', 'Organization', 'TypeStudent', 'TypeAffairs']) context[`loginProfile${name}El`] = control(`loginProfile${name}`);
context.renderLoginProfileTypeSummary = () => {};
context.updateLoginProfileStudentMeta = () => {};
run('applyLoginProfileTypeUI()');
assert.equal(control('loginProfileStudentFields').style.display, 'none');
assert.equal(control('loginProfileStudentId').required, false);
assert.equal(control('loginProfilePhone').required, true);
assert.equal(control('loginProfileLineId').required, false);
assert.equal(control('loginProfileOrganization').required, true);
assert.equal(control('loginProfileTypeSection').hidden, true);
assert.match(control('loginProfileTemporaryExpiry').textContent, /เวลาไทย/);
context.auth.currentUser = { email: 'student@dept.chula.ac.th' };
run('applyLoginProfileTypeUI()');
assert.equal(control('loginProfileStudentId').required, true);
assert.equal(control('loginProfileOrganization').required, false);
assert.equal(control('loginProfileTemporaryInfo').hidden, true);
// Email identity takes precedence over a previously saved student number.
for (const domain of ['student', 'alumni']) {
  context.auth.currentUser = { email: `6534324223@${domain}.chula.ac.th` };
  control('loginProfileStudentId').value = '1234567890';
  run('applyLoginProfileTypeUI()');
  assert.equal(control('loginProfileStudentId').value, '6534324223');
  assert.equal(control('loginProfileStudentId').readOnly, true);
  assert.equal(run('normalizeLoginProfileAcademicFields({authEmail: auth.currentUser.email, profileType: "student", studentId: "1234567890"}).studentId'), '6534324223');
}
context.auth.currentUser = { email: 'student@dept.chula.ac.th' };
run('applyLoginProfileTypeUI()');
assert.equal(control('loginProfileStudentId').readOnly, false);
// The approved Gmail exception retains its stored regular profile type.
context.auth.currentUser = { email: 'tuwanon.kimchiang@gmail.com' };
for (const type of ['student', 'affairs']) {
  context.currentUserProfileType = type;
  run('applyLoginProfileTypeUI()');
  assert.equal(run('getLoginProfileType()'), type);
  assert.equal(control('loginProfileTypeSection').hidden, false);
}
assert.equal(run('normalizeLoginProfileAcademicFields({authEmail: "tuwanon.kimchiang@gmail.com", profileType: "affairs"}).profileType'), 'affairs');
context.currentUserProfileType = 'student';
for (const email of ['6534324223@chula.ac.th', '6534324223@dept.chula.ac.th', '6534324223@a.b.chula.ac.th', ' 6534324223@STUDENT.CHULA.AC.TH ']) {
  assert.equal(run(`getStudentIdFromEmail(${JSON.stringify(email)})`), '6534324223');
  assert.equal(run(`resolveLoginProfileType(${JSON.stringify(email)}, "affairs")`), 'student');
}
for (const email of ['6534324223@evilchula.ac.th', '6534324223@chula.ac.th.evil.com', '123@chula.ac.th']) {
  assert.equal(run(`getStudentIdFromEmail(${JSON.stringify(email)})`), '');
}
assert.equal(run('resolveLoginProfileType("staff@chula.ac.th", "student")'), 'affairs');
assert.equal(run('resolveLoginProfileType("staff@dept.chula.ac.th", "affairs")'), 'affairs');
// Cached profile type cannot substitute for an active access record.
access.endsAt = new Date(Date.now() - 1);
assert.equal(run('getTemporaryAuthAccess("guest@example.com")'), null);
assert.equal(run('isLoginProfileComplete({...profile, profileType: "temporary"})'), false);
access.endsAt = new Date(Date.now() + 60000);
failRead = true;
assert.equal(await run('isAllowedAuthEmailAsync("guest@example.com")'), false);
assert.equal(run('getTemporaryAuthAccess("guest@example.com")'), null);
console.log('Temporary profile: verified access, legacy profile migration, required fields, optional LINE, expiry, account switching and failed lookup passed.');

failRead = false;
await run('isAllowedAuthEmailAsync("guest@example.com")');
context.auth.currentUser = { email: access.email };
for (const name of ['FirstName', 'LastName', 'Faculty', 'Year', 'SaveBtn']) context[`loginProfile${name}El`] = control(`loginProfile${name}`);
for (const element of controls.values()) element.reportValidity = function () { return !this.required || !!this.value.trim(); };
control('loginProfileFirstName').value = 'Guest';
control('loginProfileLastName').value = 'User';
control('loginProfileOrganization').value = 'วิทยากร';
control('loginProfilePhone').value = '0812345678';
control('loginProfileLineId').value = '';
context.normalizeAccountEmail = email => email;
context.readLoginProfiles = () => ({});
let saved;
context.writeLoginProfiles = profiles => { saved = profiles; };
context.writeRemoteLoginProfile = async (_, data) => { assert.equal(data.profileType, 'temporary'); return { ok: true }; };
for (const name of ['setLoginProfileStatus', 'setFirstLoginPromptVisible', 'applyStaffViewMode', 'publishLoginProfileState']) context[name] = () => {};
context.window.dispatchEvent = () => {};
context.CustomEvent = class {};
context.currentUserProfileType = 'student';
const saveStart = source.indexOf('  async function saveLoginProfile(');
run(source.slice(saveStart, source.indexOf('\n  function resolveSessionStart', saveStart)));
run('applyLoginProfileTypeUI()');
assert.equal(await run('saveLoginProfile(auth.currentUser)'), true);
assert.equal(saved[access.email].organization, 'วิทยากร');
assert.equal(saved[access.email].studentId, '');
assert.equal(saved[access.email].lineId, '');
control('loginProfileOrganization').value = '  ';
assert.equal(await run('saveLoginProfile(auth.currentUser)'), false);
console.log('Temporary profile save: organization persisted, no student ID or LINE required, blank organization rejected.');

// Retired personal data is resolved from current access, never kept as a type.
context.currentUserProfileType = 'personal';
context.auth.currentUser = {email:'backup@example.com'};
run('applyLoginProfileTypeUI()');
assert.equal(run('getLoginProfileType()'), 'temporary');
assert.equal(control('loginProfileStudentId').required,false);
assert.equal(control('loginProfileNickname').required,false);
assert.equal(control('loginProfileTemporaryInfo').hidden,true);
assert.equal(control('loginProfileTemporaryExpiry').textContent,'');
assert.equal(run('isLoginProfileComplete({email:"backup@example.com",profileType:"personal",firstName:"Test",lastName:"Admin",nickname:"Test",phone:"0812345678"})'),false);
assert.equal(run('resolveLoginProfileType("6534324223@student.chula.ac.th", "personal")'),'student');
assert.equal(run('resolveLoginProfileType("staff@chula.ac.th", "personal")'),'affairs');
assert.equal(run('resolveLoginProfileType(profile.email, "personal")'),'temporary');

// Staff/admin listeners can refresh the account before the temporary-access read finishes.
// The subsequent refresh for the same email must replace the initial student form.
run('temporaryAuthAccessByEmail.clear()');
context.auth.currentUser = { email: access.email };
context.currentUserProfileType = 'student';
context.loginProfileLoadedForEmail = '';
context.loginProfileLoadSeq = 0;
context.isUserAuthenticated = true;
let profiles = {};
context.readLoginProfiles = () => profiles;
context.writeLoginProfiles = value => { profiles = value; };
context.canUseRemoteProfileStore = () => true;
const pendingReads = [];
context.readRemoteLoginProfile = () => new Promise(resolve => pendingReads.push(resolve));
addFunction('applyLoginProfileToFields');
addFunction('loadLoginProfileByUser');
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(control('loginProfileStudentId').required, true);
assert.equal(await run('isAllowedAuthEmailAsync(auth.currentUser.email)'), true);
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(control('loginProfileStudentId').required, false, 'Late temporary access must replace the cached student form');
assert.equal(control('loginProfileOrganization').required, true);
assert.equal(control('loginProfileLineId').required, false);
assert.equal(pendingReads.length, 2);
pendingReads[1]({ ...context.profile, profileType: 'temporary' });
await new Promise(resolve => setImmediate(resolve));
pendingReads[0]({ ...context.profile, firstName: 'Stale', profileType: 'student' });
await new Promise(resolve => setImmediate(resolve));
assert.equal(control('loginProfileFirstName').value, 'Guest', 'Earlier profile reads must not overwrite the refreshed account');
assert.equal(run('isLoginProfileComplete(profile)'), true);
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(pendingReads.length, 2, 'Unchanged staff refreshes should reuse the loaded profile');
console.log('Temporary staff account: late access resolution refreshes required fields and ignores stale profile reads.');

// Admin status comes from verified grants, including existing personal/temporary accounts.
let adminActive = true;
context.window.sgcuSystemAdminAccess = { isAdmin: email => adminActive && email === access.email };
addFunction('isAlumniChulaEmail');
addFunction('renderLoginProfileTypeSummary');
assert.equal(run('resolveLoginProfileType(profile.email, "personal")'), 'admin');
assert.equal(run('resolveLoginProfileType("other@example.com", "admin")'), 'temporary');
const previousAcademic = { studentId: '6534324223', faculty: 'คณะเดิม', year: '4', organization: 'หน่วยงานเดิม' };
profiles[access.email] = { ...profiles[access.email], ...previousAcademic };
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(context.currentUserProfileType, 'admin');
assert.equal(control('loginProfileTypeDisplay').textContent, 'แอดมิน');
assert.equal(control('loginProfileTitle').textContent, 'ข้อมูลบัญชีผู้ใช้');
assert.equal(control('loginProfileTemporaryInfo').hidden, true);
assert.equal(control('loginProfileOrganizationField').hidden, true);
assert.equal(control('loginProfileOrganization').required, false);
assert.equal(control('loginProfileStudentId').required, false);
assert.equal(control('loginProfileStudentId-parent').hidden, true);
assert.equal(control('loginProfileStudentFields-child').hidden, true);
assert.equal(control('loginProfileNickname').required, true);
assert.equal(control('loginProfilePhone').required, true);
assert.equal(control('loginProfileLineId').required, false);
assert.equal(run('isLoginProfileComplete({...profile, nickname: "Admin"})'), true);
assert.equal(run('isLoginProfileComplete({...profile, nickname: ""})'), false);
assert.equal(run('isLoginProfileComplete({...profile, nickname: "Admin", phone: "bad"})'), false);
control('loginProfileNickname').value = 'Admin';
context.writeRemoteLoginProfile = async (_, data) => {
  assert.equal(data.profileType, 'admin');
  assert.equal(data.nickname, 'Admin');
  for (const [key, value] of Object.entries(previousAcademic)) assert.equal(data[key], value, `Admin save preserves ${key}`);
  return { ok: true };
};
// Hidden controls must not become the source of academic/organization updates.
for (const name of ['StudentId', 'Faculty', 'Year', 'Organization']) control(`loginProfile${name}`).value = 'hidden stale value';
assert.equal(await run('saveLoginProfile(auth.currentUser)'), true);
assert.equal(await run('saveLoginProfile(auth.currentUser)'), true);
for (const [key, value] of Object.entries(previousAcademic)) assert.equal(profiles[access.email][key], value);
// A new device without cached fields must omit them from the merged remote write.
const cachedAdminProfile = profiles[access.email];
profiles = {};
context.writeRemoteLoginProfile = async (_, data) => {
  for (const key of Object.keys(previousAcademic)) assert.equal(Object.hasOwn(data, key), false);
  return { ok: true };
};
assert.equal(await run('saveLoginProfile(auth.currentUser)'), true);
profiles[access.email] = cachedAdminProfile;
adminActive = false;
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(context.currentUserProfileType, 'temporary');
assert.equal(control('loginProfileOrganization').required, true);
assert.equal(control('loginProfileOrganization').value, previousAcademic.organization);
assert.equal(control('loginProfileTypeSection').hidden, true);
assert.equal(run('resolveLoginProfileType("other@example.com", "admin")'), 'temporary');
console.log('Admin account: verified classification, late grants, required fields, save and revocation passed.');

context.currentUserProfileType = 'student';
context.auth.currentUser = {email:'6534324223@alumni.chula.ac.th'};
run('renderLoginProfileTypeSummary()');
assert.equal(control('loginProfileTypeDisplay').textContent,'นิสิตเก่า');
assert.equal(run('getLoginProfileType()'),'student');
context.auth.currentUser = {email:'6534324223@student.chula.ac.th'};
run('renderLoginProfileTypeSummary()');
assert.equal(control('loginProfileTypeDisplay').textContent,'นิสิต');
context.window.sgcuSystemAdminAccess.isAdmin = () => true;
context.auth.currentUser = {email:'6534324223@alumni.chula.ac.th'};
run('renderLoginProfileTypeSummary()');
assert.equal(control('loginProfileTypeDisplay').textContent,'แอดมิน');
console.log('Account labels: alumni email displays alumni, regular student and admin labels preserved.');

// Reloading with a saved temporary profile can finish before the grant lookup.
// The late grant must republish completeness even though the profile type is unchanged.
context.window.sgcuSystemAdminAccess.isAdmin = () => false;
context.auth.currentUser = {uid:'temporary-user',email:access.email};
context.currentUserProfileType = 'student';
context.loginProfileLoadedForEmail = '';
profiles = {[access.email]:{...context.profile,profileType:'temporary'}};
run('temporaryAuthAccessByEmail.clear()');
addFunction('publishLoginProfileState');
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(context.currentUserProfileType,'temporary');
assert.equal(context.window.sgcuLoginProfileState.isComplete,false,'grant has not loaded yet');
pendingReads.at(-1)({...profiles[access.email]});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(await run('isAllowedAuthEmailAsync(auth.currentUser.email)'),true);
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(context.window.sgcuLoginProfileState.isComplete,true,'saved temporary profile unlocks after grant resolves without saving again');
console.log('Saved temporary profile reload: delayed access verification unlocks navigation without another save.');
const readsAfterVerification=pendingReads.length;
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(pendingReads.length,readsAfterVerification,'unchanged verified refresh reuses the profile');
run('temporaryAuthAccessByEmail.clear()');
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(context.window.sgcuLoginProfileState.isComplete,false,'loss of verified access blocks the same saved profile');
assert.equal(pendingReads.length,readsAfterVerification+1,'access loss invalidates the cached readiness too');

// Reload before admin grants arrive must preserve saved fields in both caches.
const savedAdmin = {...context.profile, profileType:'admin', nickname:'Admin', studentId:'6534324223', faculty:'คณะเดิม', year:'4'};
profiles = {[access.email]:{...savedAdmin}};
context.loginProfileLoadedForEmail = '';
context.currentUserProfileType = 'student';
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(profiles[access.email].nickname, 'Admin');
assert.equal(context.window.sgcuLoginProfileState.isLoading, true);
pendingReads.at(-1)({...savedAdmin});
await new Promise(resolve=>setImmediate(resolve));
assert.equal(profiles[access.email].nickname, 'Admin');
assert.equal(profiles[access.email].studentId, savedAdmin.studentId);
context.window.sgcuSystemAdminAccess.isAdmin = () => true;
let restoredStatus = '';
context.setLoginProfileStatus = text => { restoredStatus = text; };
run('loadLoginProfileByUser(auth.currentUser)');
assert.equal(context.window.sgcuLoginProfileState.isComplete, true);
assert.equal(control('loginProfileNickname').value, 'Admin');
assert.equal(restoredStatus, 'โหลดข้อมูลผู้ใช้เดิมแล้ว');
console.log('Saved admin reload: delayed grants preserve cached fields and clear the profile warning.');
