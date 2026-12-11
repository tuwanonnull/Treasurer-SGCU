import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync('web/js/features/project/app.sorting-auth.js','utf8');
const context=vm.createContext({
 staffViewMode:'staff',isUserAuthenticated:true,currentUserProfileType:'student',staffAuthUser:{email:'test@example.com'},currentRepresentativeApprovalState:{hasApproved:false},
 getAllowedStaffPagesByProfile:()=>new Set(['login','system-admin-staff','retention-admin-staff']),isHeadStaffProfile:()=>true,STAFF_FULL_ACCESS_PAGES:new Set(['login','staff-approval']),
 window:{sgcuAuth:{auth:{currentUser:{email:'test@example.com'}}},sgcuSystemAdminAccess:{isAdmin:()=>false}},
 SGCU_APP_CONFIG:{projectLive:{enabled:false}}
});
vm.runInContext(source.match(/function getAllowedPagesForCurrentState\([^]*?\n\}/)[0],context);
assert.equal(context.getAllowedPagesForCurrentState().has('system-admin-staff'),false,'Head or forged annual allowlist must not expose system admin route');
assert.equal(context.getAllowedPagesForCurrentState().has('retention-admin-staff'),false);
context.window.sgcuSystemAdminAccess.isAdmin=()=>true;
assert.equal(context.getAllowedPagesForCurrentState().has('system-admin-staff'),true);
assert.equal(context.getAllowedPagesForCurrentState().has('retention-admin-staff'),true);
assert.equal(context.getAllowedPagesForCurrentState('normal').has('retention-admin-staff'),false);
assert.equal(context.getAllowedPagesForCurrentState('normal').has('system-admin-staff'),false);
context.window.sgcuSystemAdminAccess.isAdmin=()=>false;
assert.equal(context.getAllowedPagesForCurrentState().has('system-admin-staff'),false,'Revoked admin loses page access');
assert.equal(context.getAllowedPagesForCurrentState().has('retention-admin-staff'),false);
context.isUserAuthenticated=false;
assert.equal(context.getAllowedPagesForCurrentState().has('system-admin-staff'),false);
console.log('System admin navigation: admin-only staff route, annual allowlist bypass denied, normal mode and revocation passed.');

// Exercise the final menu pass, which previously overwrote the route permission.
context.isUserAuthenticated=true;
context.staffViewMode='staff';
context.navLinksAll=['system-admin-staff','staff-approval','login'].flatMap(page=>[
 {dataset:{page},style:{}},{dataset:{page},style:{}}
]);
context.document={getElementById:()=>({style:{}})};
context.syncDesktopNavGroupVisibility=()=>{};
context.syncMobileNavGroupVisibility=()=>{};
context.syncMobileBottomNavVisibility=()=>{};
vm.runInContext(source.match(/function updateNavForStaff\([^]*?\n\}/)[0],context);
// Match production: admin is a head, but its annual catalog excludes the admin route.
context.getAllowedStaffPagesByProfile=()=>new Set(['login','staff-approval']);
context.window.sgcuSystemAdminAccess.isAdmin=()=>true;
context.updateNavForStaff(context.staffAuthUser);
assert.ok(context.navLinksAll.filter(link=>link.dataset.page==='system-admin-staff').every(link=>link.style.display===''),'Admin route stays visible in desktop and mobile menu passes');
context.window.sgcuSystemAdminAccess.isAdmin=()=>false;
context.getAllowedStaffPagesByProfile=()=>new Set(['login','staff-approval','system-admin-staff']);
context.updateNavForStaff(context.staffAuthUser);
assert.ok(context.navLinksAll.filter(link=>link.dataset.page==='system-admin-staff').every(link=>link.style.display==='none'),'Revocation and forged annual grants cannot expose admin menu');
console.log('Final staff menu pass: system-admin visibility and revocation match effective route permissions.');
