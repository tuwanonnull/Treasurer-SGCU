import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const helper=await readFile('web/js/core/app.organization-layout.js','utf8');
const org=await readFile('web/js/features/org/app.org.js','utf8');
const data=await readFile('web/js/features/project/app.data.js','utf8');
const readers=data.slice(data.indexOf('async function loadOrgFiltersFromFirestore()'),data.indexOf('// โหลดตัวเลือก filter'));
function context(grouped=true,extra={}){
 const c=vm.createContext({window:{},SGCU_APP_CONFIG:{firestore:{...(grouped?{organizationLayout:'grouped-v1'}:{}),collections:{publicCache:'publicCache'}}},...extra});
 vm.runInContext(helper,c);vm.runInContext(org,c);vm.runInContext(readers,c);return c;
}
test('default paths remain legacy; grouped paths and cache do not mutate shared config',()=>{
 const c=context(false),api=c.window.sgcuOrganizationLayout;
 assert.equal(api.collection('organizationCatalog'),'organizationCatalog');assert.equal(api.publicCache(),'publicCache');assert.equal(api.cacheKey('cache'),'cache');
 const g=context(),a=g.window.sgcuOrganizationLayout;
 assert.equal(a.collection('organizationCatalog'),'organizations/main/catalog');assert.equal(a.collection('orgStructureMembers'),'organizations/main/chartMembers');assert.equal(a.collection('organizationRepresentativeApplications'),'organizations/main/representativeApplications');
 assert.equal(a.collection('budgetApprovalRequests'),'budgetApprovalRequests');assert.equal(a.publicCache(),'system/cache/entries');assert.equal(g.SGCU_APP_CONFIG.firestore.collections.publicCache,'publicCache');assert.equal(a.cacheKey('cache'),'cache:organizations-grouped-v1');
});
test('empty grouped remote cache is authoritative and only reads new cache paths',async()=>{
 const c=context(),paths=[];
 c.window.sgcuFirestore={db:{},doc:(_,path,id)=>{paths.push(path+'/'+id);return id;},getDoc:async()=>({exists:()=>true,data:()=>({rows:[],items:[]})})};
 assert.equal((await vm.runInContext('loadOrgStructureFromPublicCache()',c)).length,1);
 assert.equal((await vm.runInContext('loadOrgFiltersFromPublicCache()',c)).length,0);
 assert.deepEqual(paths,['system/cache/entries/orgStructure','system/cache/entries/organizationCatalog']);
});
test('empty grouped source stays empty and uses status-filtered queries',async()=>{
 const c=context(),paths=[],filters=[];
 c.window.sgcuFirestore={db:{},collection:(_,path)=>{paths.push(path);return path;},where:(...args)=>{filters.push(args);return args;},query:(...args)=>args,getDocs:async()=>({forEach:()=>{}})};
 assert.equal((await vm.runInContext('loadOrgStructureFromFirestore()',c)).length,1);
 assert.equal((await vm.runInContext('loadOrgFiltersFromFirestore()',c)).length,0);
 assert.deepEqual(paths,['organizations/main/chartMembers','organizations/main/catalog']);
 assert.deepEqual(filters,[['status','==','published'],['status','==','active']]);
});
test('grouped SDK absence and permission errors propagate instead of becoming empty data',async()=>{
 const c=context();
 for(const fn of ['loadOrgStructureFromFirestore','loadOrgFiltersFromFirestore','loadOrgStructureFromPublicCache','loadOrgFiltersFromPublicCache'])await assert.rejects(vm.runInContext(fn+'()',c),/ยังไม่พร้อม/);
 c.window.sgcuFirestore={db:{},doc:()=>({}),getDoc:async()=>{throw Error('permission-denied');}};
 for(const fn of ['loadOrgStructureFromPublicCache','loadOrgFiltersFromPublicCache'])await assert.rejects(vm.runInContext(fn+'()',c),/permission-denied/);
});
test('empty grouped chart cache never loads staff-profile fallback',async()=>{
 const c=context();let rendered;
 c.window.sgcuFirestore={db:{},doc:()=>({}),getDoc:async()=>({exists:()=>true,data:()=>({rows:[]})})};
 c.document={getElementById:()=>null};c.orgStructureSkeletonEl=null;
 c.clearLoadError=(key)=>assert.equal(key,'orgStructure');
 c.renderOrgStructure=(rows,staff)=>{rendered={rows,staff};};
 c.loadOrgStaffProfilesFromFirestore=()=>{throw Error('unexpected legacy profile fallback');};
 await vm.runInContext('loadOrgStructure()',c);assert.equal(rendered.rows.length,1);assert.equal(rendered.staff,null);
});
test('organization cache writers publish only to the selected cache and remove hidden rows',async()=>{
 for(const grouped of [false,true])for(const [file,fn,rows] of [
  ['organization-catalog-save.js.inc','syncPublicOrganizationCatalogCache',[{id:'visible',status:'active',name:'A'},{id:'hidden',status:'archived'}]],
  ['staff-directory.js.inc','syncPublicOrgStructureCache',[{id:'visible',status:'published',row:['visible']},{id:'hidden',status:'draft',row:['hidden']}]]
 ]){
  const c=context(grouped),source=await readFile('web/js/features/staff/app.staff-access.parts/'+file,'utf8');
  const start=source.indexOf('  const '+fn+' ='),end=source.indexOf('\n  };',start)+5;
  let written;
  Object.assign(c,{resolveStore:()=>true,COLLECTION_PUBLIC_CACHE:'publicCache',readCurrentUser:()=>({email:'staff@example.invalid'}),getCurrentAuthEmail:()=>'',firestore:{db:{},doc:(_,path,id)=>path+'/'+id,setDoc:async(path,data)=>{written={path,data};}}});
  vm.runInContext(source.slice(start,end)+'\nglobalThis.sync='+fn+';',c);
  await c.sync(rows);
  assert(written.path.startsWith(grouped?'system/cache/entries/':'publicCache/'));
  assert(!JSON.stringify(written.data).includes('hidden'));
  if(grouped){c.resolveStore=()=>false;await assert.rejects(c.sync(rows),/ยังไม่พร้อม/);}
 }
});
test('public chart reader accepts Firestore-safe row maps and legacy arrays',async()=>{
 for(const grouped of [false,true])for(const wrapped of [false,true]){
  const c=context(grouped),rows=[['code','name'],['SGCU69.10.00.01-001','member']];
  c.window.sgcuFirestore={db:{},doc:()=>({}),getDoc:async()=>({exists:()=>true,data:()=>({rows:wrapped?rows.map(values=>({values})):rows})})};
  const actual=await vm.runInContext('loadOrgStructureFromPublicCache()',c);
  assert.equal(JSON.stringify(actual),JSON.stringify(rows));
 }
});
