import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../../web/js/features/budget/app.budget-request.js',import.meta.url),'utf8');
const helper=source.slice(source.indexOf('  const mutateBudgetRequestOnServer ='),source.indexOf('  const buildRequestPayload ='));
let sent,deny=false,current={uid:'rep',getIdToken:async()=> 'verified-token'};
const context=vm.createContext({readCurrentUser:()=>current,editingRequestVersion:{seconds:123,nanoseconds:987},window:{sgcuAuth:{auth:{app:{options:{projectId:'demo-budget-meeting'}}}},sgcuMeetingEmulator:true},AbortController,setTimeout,clearTimeout,fetch:async(url,options)=>{sent={url,...options,body:JSON.parse(options.body)};return {ok:!deny,json:async()=>deny?{error:'ต้องเป็นตัวแทนของปีนี้'}:{id:'request'}};}});
vm.runInContext(helper+'\nglobalThis.mutate=mutateBudgetRequestOnServer;',context);
await context.mutate('update',{projectName:'Shared edit'},{id:'request',updatedAt:{seconds:999}});
assert.equal(sent.url,'http://127.0.0.1:5001/demo-budget-meeting/asia-southeast1/budgetRequests');assert.equal(sent.headers.Authorization,'Bearer verified-token');assert.deepEqual(sent.body.expectedUpdatedAt,{seconds:123,nanoseconds:987});
await context.mutate('delete',null,{id:'request',updatedAt:{seconds:456,nanoseconds:1}});assert.deepEqual(sent.body.expectedUpdatedAt,{seconds:456,nanoseconds:1});
deny=true;await assert.rejects(context.mutate('create',{}),e=>e.budgetRequestError&&e.message==='ต้องเป็นตัวแทนของปีนี้');
console.log('Budget browser transport: correct endpoint, verified token, edit-time revision, delete revision and actionable errors passed.');

// Exercise the live reader and the actual budget summarizer with delayed pages.
const pages=[];
const store={
  collection:(_,path)=>path, where:(field,op,value)=>row=>row[field]===value,
  and:(...filters)=>row=>filters.every(fn=>fn(row)),or:(...filters)=>row=>filters.some(fn=>fn(row)),
  limit:limit=>({limit}),startAfter:doc=>({after:doc.id}),
  query:(path,filter,...constraints)=>({path,filter,...Object.assign({},...constraints)}),
  onSnapshot(query,options,receive,fail){
    const page={query,receive,fail};
    pages.push(page);
    return ()=>page.closed=true;
  }
};
const totals=vm.createContext({
  window:{sgcuFirestore:store},orgTotalsVisible:true,selectedOrgTotalsRoundId:'B',
  REQUEST_COLLECTION:'services/budget/requests',BUDGET_REQUEST_LIST_LIMIT:500,
  populateOrgTotalsRoundOptions(){},getCurrentRepresentativeOrgType:()=>'club',
  readCurrentUserEmail:()=>'rep@example.invalid',normalizeOrgText:String,
  isSameRepresentativeOrgType:r=>r.organizationType==='club',toBudgetAmount:Number,
  collectRepresentativeOrgNameOptions:()=>[],orgTotalsOrgCountEl:{},orgTotalsProjectCountEl:{},
  orgTotalsRequestedAmountEl:{},orgTotalsApprovedAmountEl:{},
  setOrgTotalsEmptyState:()=>{totals.summary=null;}
});
const part=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
vm.runInContext(await readFile(new URL('../../web/js/core/app.live-pages.js',import.meta.url),'utf8'),totals);
vm.runInContext('let unsubscribeOrgBudgetTotals;\n'+
  part('  const getRequestRoundId =',';')+';\n'+
  part('  const summarizeOrgBudgetRows =','  const setOrgTotalsEmptyState =')+
  'const renderOrgBudgetTotals=rows=>globalThis.summary=summarizeOrgBudgetRows(rows);\n'+
  part('  const subscribeOrgBudgetTotals =','  const subscribeMyRequests =')+
  'globalThis.load=subscribeOrgBudgetTotals;',totals);
const record=(id,rounds)=>({id,data:()=>({organizationType:'club',organizationName:'Demo',estimatedExpense:10,approvedAmount:8,...rounds})});
const rows=Array.from({length:500},(_,i)=>record(i,{budgetRoundId:'B'}));
totals.load();
const head=pages.at(-1);
assert.equal(head.query.limit,500);
assert.equal(head.query.filter({organizationType:'club',budgetRoundId:'A'}),false);
assert.equal(head.query.filter({organizationType:'club',currentBudgetRoundId:'B'}),true);
assert.equal(head.query.filter({organizationType:'other',budgetRoundId:'B'}),false);
head.receive({docs:rows.slice(0,499),metadata:{fromCache:true}});
assert.equal(totals.summary,null);
head.receive({docs:rows.slice(0,499)});
assert.equal(totals.summary[0].projectCount,499);
head.receive({docs:rows});
assert.equal(totals.summary,null);
const tail=pages.at(-1);
assert.equal(tail.query.after,499);
tail.receive({docs:[]});
assert.equal(totals.summary[0].projectCount,500);
tail.receive({docs:[record(500,{currentBudgetRoundId:'B'}),record(501,{budgetRoundId:'A',currentBudgetRoundId:'B'})]});
assert.equal(totals.summary[0].requestedAmount,5010);
assert.equal(totals.summary[0].approvedAmount,4008);
tail.fail({code:'unavailable'});
assert.equal(totals.summary,null);
assert.equal(totals.orgTotalsRequestedAmountEl.textContent,'—');
totals.selectedOrgTotalsRoundId='A';
totals.load();
assert.ok(head.closed && tail.closed);
pages.at(-1).receive({docs:[record(502,{budgetRoundId:'A'})]});
tail.receive({docs:[]});
assert.equal(totals.summary[0].projectCount,1);
totals.orgTotalsVisible=false;
totals.load();
assert.ok(pages.every(p=>p.closed));
console.log('Budget totals: server pages, 499/500/501, legacy rounds, errors and stale callbacks passed.');
