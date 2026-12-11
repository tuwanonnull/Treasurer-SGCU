import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile('web/js/features/project/app.sorting-auth.js','utf8');
const fn=source.slice(source.indexOf('function getAllowedPagesForCurrentState('),source.indexOf('\nfunction getStaffProfileByEmail'));
for(const authenticated of [true,false]) for(const mode of ['staff','normal']) for(const grants of [[],['content-management-staff'],['content-news-staff'],['content-documents-staff'],['content-news-staff','content-documents-staff']]){
 const context={window:{},isUserAuthenticated:authenticated,currentUserProfileType:'staff',staffViewMode:mode,staffAuthUser:{},currentRepresentativeApprovalState:{},getAllowedStaffPagesByProfile:()=>new Set(grants),isHeadStaffProfile:()=>false};
 const pages=vm.runInNewContext(`${fn}\ngetAllowedPagesForCurrentState()`,context);
 assert.equal(pages.has('content-management-staff'),authenticated&&mode==='staff'&&grants.some(page=>page==='content-news-staff'||page==='content-documents-staff'));
 for(const editor of ['content-news-staff','content-documents-staff'])assert.equal(pages.has(editor),authenticated&&mode==='staff'&&grants.includes(editor));
}
console.log('Content hub follows editor grants; hub-only grants never grant editor access.');
