// Preserve each authorization decision while resolving shared documents once.
// Applied to generated migration rules and to reviewed production overlays.
export function optimizePermissionRules(source) {
  let rules=source;
  const replace=(name,body)=>{
    const pattern=new RegExp(`    function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}`);
    if(!pattern.test(rules))throw Error('Missing permission helper: '+name);
    rules=rules.replace(pattern,()=>body);
  };
  for(const [name,cohort,fallback] of [['peopleLayout','cohort','invalid'],['systemLayout','cohort','invalid'],['serviceLayout','cohort','invalid'],['contentLayout',"'content'",'legacy'],['organizationLayout',"'organizations'",'legacy']]) {
    const args=cohort==='cohort'?'cohort':'';
    replace(name,`    function ${name}(${args}) {
      let runtime = get(/databases/$(database)/documents/system/migrations/control/runtime);
      return runtime != null && runtime.data.get('layouts', null) is map
        ? runtime.data.layouts.get(${cohort}, 'invalid')
        : markerLayout(${cohort}, '${fallback}');
    }`);
  }
  const helper=`    function markerLayout(cohort, fallback) {
      let marker = get(/databases/$(database)/documents/system/migrations/layout/$(cohort));
      return marker == null ? 'legacy' : marker.data.get('activeLayout', fallback);
    }
`;
  if(rules.includes('    function markerLayout('))throw Error('Permission optimizer already applied');
  rules=rules.replace('    function peopleLayout(',helper+'    function peopleLayout(');
  replace('runtimeWritable',`    function runtimeWritable() {
      let runtime = get(/databases/$(database)/documents/system/migrations/control/runtime);
      return runtime == null || (runtime.data.epoch is int && runtime.data.epoch > 0 && runtime.data.writesPaused == false);
    }`);
  replace('peopleValid',`    function peopleValid() {
      let runtime = get(/databases/$(database)/documents/system/migrations/control/runtime);
      return runtime != null && runtime.data.get('layouts', null) is map
        ? (runtime.data.layouts.get('identity', 'invalid') in ['legacy','grouped-v1'] &&
           runtime.data.layouts.get('personnel', 'invalid') in ['legacy','grouped-v1'])
        : (peopleLayout('identity') in ['legacy','grouped-v1'] && peopleLayout('personnel') in ['legacy','grouped-v1']);
    }`);
  for(const name of ['peopleWritable','systemWritable','serviceWritable'])replace(name,`    function ${name}(cohort) {
      let marker = get(/databases/$(database)/documents/system/migrations/layout/$(cohort));
      return marker == null || marker.data.get('writesPaused', true) == false;
    }`);
  replace('hasStaffProfile',`    function hasStaffProfile() {
      let profile = get(staffProfilePath());
      return profile != null && signedIn() && retentionAccessValid(profile.data);
    }`);
  replace('isHeadStaff',`    function isHeadStaff() {
      let profile = get(staffProfilePath());
      return (profile != null && signedIn() && retentionAccessValid(profile.data) && activeHeadProfile(profile.data)) || isBootstrapHeadStaff();
    }`);
  replace('canManageBorrowAssets',`    function canManageBorrowAssets() {
      let profile = get(staffProfilePath());
      return (profile != null && signedIn() && retentionAccessValid(profile.data) && profileCanManageBorrowAssets(profile.data)) || isBootstrapHeadStaff();
    }`);
  // Keep annual permissions and expiry checks, but reuse the fetched profile.
  replace('canManageAnnualService',`    function canManageAnnualService(year, field) {
      let profile = get(staffProfilePath());
      return isSystemAdmin() || (profile != null && signedIn() &&
        retentionYearValid(profile.data, field, year) && profile.data.get("active", true) != false && profile.data.get("disabled", false) != true &&
        year != "" && year in profile.data.get(field, []));
    }`);
  replace('canManageBorrowYear',`    function canManageBorrowYear(year) {
      let profile = get(staffProfilePath());
      return isSystemAdmin() || (profile != null && signedIn() && borrowProfileInYear(profile.data, year));
    }`);
  replace('isOwnerByUid',`    function isOwnerByUid(uid) {
      return request.auth != null && uid == request.auth.uid && signedIn();
    }`);
  replace('isOwnerByEmail',`    function isOwnerByEmail(email) {
      return request.auth != null && email == request.auth.token.email && signedIn();
    }`);
  // An unchanged year needs only one annual authorization evaluation.
  rules=rules.replaceAll('canManageAnnualService(request.resource.data.get("academicYear", ""), "headAcademicYears") &&\n        request.resource.data.applicantEmail',
    '(request.resource.data.get("academicYear", "") == resource.data.get("academicYear", "") ||\n          canManageAnnualService(request.resource.data.get("academicYear", ""), "headAcademicYears")) &&\n        request.resource.data.applicantEmail');
  // These comparisons are reached only after signedIn(), an annual grant, or
  // voter() has authenticated the request. Do not re-run that policy for IDs.
  for(const [before,after] of [
    ['request.resource.data.ownerUid == userUid()', 'request.resource.data.ownerUid == request.auth.uid'],
    ['request.resource.data.uid == userUid()', 'request.resource.data.uid == request.auth.uid'],
    ['.data.uid == userUid()', '.data.uid == request.auth.uid'],
    ['request.resource.data.updatedBy == userEmail()', 'request.resource.data.updatedBy == rawAuthEmail()'],
    ['.data.email == userEmail().lower()', '.data.email == rawAuthEmail().lower()'],
    ['request.resource.data.requesterEmail == userEmail()', 'request.resource.data.requesterEmail == rawAuthEmail()']
  ])rules=rules.replaceAll(before,after);
  rules=rules.replaceAll('canManageAnnualService(resource.data.get("academicYear", ""), "budgetAcademicYears") &&\n        canManageAnnualService(request.resource.data.get("academicYear", ""), "budgetAcademicYears")',
    'canManageAnnualService(resource.data.get("academicYear", ""), "budgetAcademicYears") &&\n        (request.resource.data.get("academicYear", "") == resource.data.get("academicYear", "") || canManageAnnualService(request.resource.data.get("academicYear", ""), "budgetAcademicYears"))');
  return rules;
}
