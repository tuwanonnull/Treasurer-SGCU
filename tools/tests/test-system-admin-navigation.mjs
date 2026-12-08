import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync('web/js/features/project/app.sorting-auth.js','utf8');
const context=vm.createContext({
 staffViewMode:'staff',isUserAuthenticated:true,currentUserProfileType:'student',staffAuthUser:{email:'test@example.com'},currentRepresentativeApprovalState:{hasApproved:false},
 getAllowedStaffPagesByProfile:()=>new Set(['login','system-admin-staff']),isHeadStaffProfile:()=>true,STAFF_FULL_ACCESS_PAGES:new Set(['login','staff-approval']),
 window:{sgcuAuth:{auth:{currentUser:{email:'test@example.com'}}},sgcuSystemAdminAccess:{isAdmin:()=>false}},
 SGCU_APP_CONFIG:{projectLive:{enabled:false}}
});
vm.runInContext(source.match(/function getAllowedPagesForCurrentState\([^]*?\n\}/)[0],context);
assert.equal(context.getAllowedPagesForCurrentState().has('system-admin-staff'),false,'Head or forged annual allowlist must not expose system admin route');
context.window.sgcuSystemAdminAccess.isAdmin=()=>true;
assert.equal(context.getAllowedPagesForCurrentState().has('system-admin-staff'),true);
assert.equal(context.getAllowedPagesForCurrentState('normal').has('system-admin-staff'),false);
context.window.sgcuSystemAdminAccess.isAdmin=()=>false;
assert.equal(context.getAllowedPagesForCurrentState().has('system-admin-staff'),false,'Revoked admin loses page access');
context.isUserAuthenticated=false;
assert.equal(context.getAllowedPagesForCurrentState().has('system-admin-staff'),false);
console.log('System admin navigation: admin-only staff route, annual allowlist bypass denied, normal mode and revocation passed.');
