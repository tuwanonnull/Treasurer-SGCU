import { readScriptSource } from "../lib/source-includes.mjs";
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../../web/js/features/project/app.sorting-auth.js',import.meta.url),'utf8');
const start=source.indexOf('function getAllowedPagesForCurrentState('),end=source.indexOf('\nfunction ',start+1);
assert.ok(start>=0 && end>start);
const fn=source.slice(start,end);
const navStart=source.indexOf('function updateNavForStaff('),navEnd=source.indexOf('\nfunction ',navStart+1);
const navFn=source.slice(navStart,navEnd);
for(const mode of ['normal','staff'])for(const staff of [false,true])for(const [email,authenticated,allowed] of [
 ['6534324223@student.chula.ac.th',true,true],['tuwanon.kimchiang@gmail.com',true,true],
 ['6740193226@student.chula.ac.th',true,false],['other@student.chula.ac.th',true,false],
 ['tuwanon.kimchiang@gmail.com',false,false]
]){
 const context={window:{sgcuAuth:{auth:{currentUser:{email}}},sgcuSystemAdminAccess:{isAdmin:value=>value==='tuwanon.kimchiang@gmail.com'}},SGCU_APP_CONFIG:{projectLive:{enabled:true}},isUserAuthenticated:authenticated,currentUserProfileType:'staff',currentRepresentativeApprovalState:{hasApproved:false},staffAuthUser:staff?{}:null,staffViewMode:mode,getAllowedStaffPagesByProfile:()=>new Set(['home']),isHeadStaffProfile:()=>false,isSecretaryStaffProfile:()=>false,isAssistantStaffProfile:()=>false};
 const result=vm.runInNewContext(`${fn}\ngetAllowedPagesForCurrentState()`,context);
 const link={dataset:{page:'project-live-staff'},style:{display:allowed?'':'none'}};
 Object.assign(context,{navLinksAll:[link],document:{getElementById:()=>null},syncDesktopNavGroupVisibility:()=>{},syncMobileNavGroupVisibility:()=>{},syncMobileBottomNavVisibility:()=>{}});
 vm.runInNewContext(`${fn}\n${navFn}\nupdateNavForStaff(staffAuthUser)`,context);
 assert.equal(link.style.display!=='none',allowed,`final menu visibility: ${email} mode=${mode} staff=${staff}`);
 assert.equal(result.has('project-live-staff'),allowed,`${email} authenticated=${authenticated} staff=${staff}`);
}
const docsContext={window:{sgcuAuth:{auth:{currentUser:{email:'document-staff@example.com'}}}},SGCU_APP_CONFIG:{projectLive:{enabled:true}},isUserAuthenticated:true,currentUserProfileType:'staff',currentRepresentativeApprovalState:{hasApproved:false},staffAuthUser:{},staffViewMode:'staff',getAllowedStaffPagesByProfile:()=>new Set(['system-data-staff']),isHeadStaffProfile:()=>false,isSecretaryStaffProfile:()=>false,isAssistantStaffProfile:()=>false};
assert.ok(vm.runInNewContext(`${fn}\ngetAllowedPagesForCurrentState()`,docsContext).has('project-live-staff'));
console.log('Project hub retains existing year-68 access and admits system-data staff to document settings; project API gating remains separate.');

const html=await readFile(new URL('../../web/index.html',import.meta.url),'utf8');
for(const role of ['General','Staff']){
 const section=html.split(`id="desktopNav${role}"`)[1]?.split('id="desktopNav')[0];
 assert.equal(section?.includes('data-page="project-live-staff"'),role==='Staff',`Desktop ${role} entry`);
}
for(const role of ['general','staff']){
 const groups=[...html.matchAll(/<details class="mobile-menu-group" data-mobile-nav="(general|staff)">([\s\S]*?)<\/details>/g)];
 assert.equal(groups.some(([,r,body])=>r===role && body.includes('data-page="project-live-staff"')),role==='staff',`Mobile ${role} entry`);
}
console.log('Project entry is present only in staff navigation on desktop and mobile; general navigation has no entry.');

const explicitProjectContext={...docsContext,getAllowedStaffPagesByProfile:()=>new Set(['project-live-staff'])};
assert.ok(vm.runInNewContext(`${fn}\ngetAllowedPagesForCurrentState()`,explicitProjectContext).has('project-live-staff'));
assert.equal(vm.runInNewContext(`${fn}\ngetAllowedPagesForCurrentState()`,{...explicitProjectContext,isUserAuthenticated:false}).has('project-live-staff'),false);
const staffAccessSource=await readScriptSource(new URL('../../web/js/features/staff/app.staff-access.js',import.meta.url));
assert.ok(staffAccessSource.includes('{ id: "project-live-staff", label: "จัดการโครงการ" }'));
console.log('Explicit project page grants are selectable and retained only for authenticated users.');

// Reading replay permissions for another mode must not switch the user's mode.
const tourContext = vm.createContext({ ...explicitProjectContext, staffViewMode: 'normal' });
vm.runInContext(fn, tourContext);
assert.equal(vm.runInContext("getAllowedPagesForCurrentState('staff').has('project-live-staff')", tourContext), true);
assert.equal(vm.runInContext("getAllowedPagesForCurrentState('normal').has('meeting-room-booking')", tourContext), true);
assert.equal(tourContext.staffViewMode, 'normal');

// Public finance routes require login, including direct hashes and logout.
const routeContext = vm.createContext({ ...docsContext, staffAuthUser: null, staffViewMode: 'normal' });
vm.runInContext(fn, routeContext);
const initSource = await readFile(new URL('../../web/js/core/app.init.js', import.meta.url), 'utf8');
const guardStart = initSource.indexOf('    if (!isNavPageVisible(targetPage)) {');
const guardEnd = initSource.indexOf('\n    let consentAccepted', guardStart);
assert.ok(guardStart >= 0 && guardEnd > guardStart);
const redirects = [];
Object.assign(routeContext, {
  isNavPageVisible: page => routeContext.getAllowedPagesForCurrentState().has(page),
  getPreferredPageForState: () => 'home',
  navLinksAll: ['project-status', 'financial-docs'].map(page => ({ dataset: { page, visible: 'authenticated' }, style: {} })),
  currentPage: 'home',
  history: { replaceState: (_state, _title, hash) => redirects.push(hash) },
  switchPage: async page => redirects.push(page)
});
vm.runInContext(`async function checkDirectRoute(targetPage, fromHash = true) {${initSource.slice(guardStart, guardEnd)}\n}`, routeContext);
for (const authenticated of [false, true, false]) {
  routeContext.isUserAuthenticated = authenticated;
  for (const page of ['project-status', 'financial-docs']) {
    assert.equal(routeContext.getAllowedPagesForCurrentState().has(page), authenticated);
    redirects.length = 0;
    await routeContext.checkDirectRoute(page);
    assert.deepEqual(redirects, authenticated ? [] : ['#login', 'login']);
  }
  for (const page of ['home', 'about', 'news', 'login']) {
    assert.ok(routeContext.getAllowedPagesForCurrentState().has(page));
  }
}
console.log('Finance direct hashes redirect guests to login, allow signed-in users and block again after logout.');
