import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { setupVisitorUsers } from '../../web/js/integrations/app.visitor-users.js';
const originalFetch=globalThis.fetch;
const target={SGCU_APP_CONFIG:{authDirectory:{apiUrl:'https://example.test/authDirectory'}}};
setupVisitorUsers({auth:{currentUser:{getIdToken:async()=>'user-token'}}},target);
try {
 globalThis.fetch=async(url,options)=>{assert.equal(url,'https://example.test/authDirectory');assert.equal(options.headers.Authorization,'Bearer user-token');assert.equal(JSON.parse(options.body).search,'name');return {ok:true,json:async()=>({rows:[],more:false})};};
 assert.deepEqual((await target.sgcuVisitorUsers.read({search:'name'})).rows,[]);
 globalThis.fetch=async()=>({ok:false,json:async()=>({error:'ไม่มีสิทธิ์'})});
 await assert.rejects(target.sgcuVisitorUsers.read(),/ไม่มีสิทธิ์/);
} finally {globalThis.fetch=originalFetch;}
const source=await readFile('web/js/features/project/app.sorting-auth.js','utf8');
const fn=source.slice(source.indexOf('function getAllowedPagesForCurrentState('),source.indexOf('\nfunction getStaffProfileByEmail'));
const routes=['system-data-staff','activity-log-staff','visitor-stats-staff'];
for(const authenticated of [true,false]) for(const grant of routes) {
 const ctx=vm.createContext({window:{},isUserAuthenticated:authenticated,currentUserProfileType:'staff',staffViewMode:'staff',staffAuthUser:{},currentRepresentativeApprovalState:{},getAllowedStaffPagesByProfile:()=>new Set([grant]),isHeadStaffProfile:()=>false});
 vm.runInContext(fn,ctx);
 for(const route of routes) assert.equal(ctx.getAllowedPagesForCurrentState().has(route),false,`Ordinary staff grant ${grant} must not expose restricted route ${route}`);
}
console.log('Auth directory client: authenticated requests, error propagation and route permissions passed.');
