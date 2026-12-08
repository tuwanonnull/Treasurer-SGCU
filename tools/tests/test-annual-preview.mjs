import assert from 'node:assert/strict';
const base=process.env.ANNUAL_PREVIEW_URL||'http://127.0.0.1:4200';
async function call(input){const r=await fetch(base+'/borrow-api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});return {status:r.status,...await r.json()};}
const root=await (await fetch(base)).text();assert.match(root,/5. โครงการเก่า/);assert.match(root,/href="\/staff"/);
assert.match(await(await fetch(base+'/staff')).text(),/กลับไปทดสอบยืมพัสดุ/);
for(const [scenario,actor,status,year] of [['own','head68',200,'2568'],['other','head68',403,'2569'],['admin','admin',200,'2569'],['linked','head68',200,'2568']]){
 await call({action:'scenario',scenario});const r=await call({action:'approve',actor});assert.equal(r.status,status,JSON.stringify(r));assert.equal(r.request.academicYear,year);assert.equal(r.stock.reserved,status===200?1:0);assert.equal(r.request.status,status===200?'approved':'pending');
}
await call({action:'scenario',scenario:'boundary'});
let r=await call({action:'date',actor:'head68',date:'2026-06-01'});assert.equal(r.status,403);assert.equal(r.request.pickupDate,'2026-05-31');
r=await call({action:'date',actor:'admin',date:'2026-06-01'});assert.equal(r.status,200);assert.equal(r.request.academicYear,'2569');
await call({action:'scenario',scenario:'linked'});r=await call({action:'date',actor:'head68',date:'2026-11-01'});assert.equal(r.status,200);assert.equal(r.request.academicYear,'2568');
await call({action:'scenario',scenario:'own'});
console.log('Annual preview: navigation, all five scenarios, permission denial with stock rollback, date move, old project and reset passed.');
