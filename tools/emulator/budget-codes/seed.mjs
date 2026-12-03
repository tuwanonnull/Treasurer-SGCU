import fs from 'node:fs/promises';
import path from 'node:path';
import { LOCAL, PROJECT, PORTS, documentsPath, emulatorRequest, dataOf, fieldsOf } from './shared.mjs';
export async function readSnapshot() {
  const snapshot=JSON.parse(await fs.readFile(path.join(LOCAL,'snapshot.json'),'utf8'));
  if(snapshot.version!==1 || snapshot.sourceProject!=='departmentwebsite-5aec1' || snapshot.productionWrites!==0)throw Error('Unexpected snapshot');
  return snapshot;
}
export async function seed(mode='baseline') {
  if(!['baseline','candidates','large'].includes(mode))throw Error('Unknown test scenario');
  const snapshot=await readSnapshot();
  const docs=Object.entries(snapshot.collections).flatMap(([collection,rows])=>rows.map(row=>({collection,...structuredClone(row)})));
  const examples=snapshot.collections.budgetApprovalRequests.filter(doc=>{
    const r=dataOf(doc);return r.organizationCode&&r.status==='approved';
  });
  if(!examples.length)throw Error('No eligible sample organizations');
  const count=mode==='candidates'?12:mode==='large'?1005:0;
  for(let i=0;i<count;i++) {
    const source=examples[i%examples.length];
    const fields=structuredClone(source.fields);
    fields.projectName={stringValue:`[ทดสอบ ${mode}] โครงการสำเนา ${String(i+1).padStart(4,'0')}`};
    fields.projectCodeGenerated={stringValue:mode==='large'&&i<1002?`TEST69-LOAD.${String(i+1).padStart(4,'0')}`:''};
    fields.createdAt={timestampValue:mode==='large'?(i>=1002?'2020-01-01T00:00:00Z':'2021-01-01T00:00:00Z'):'2030-01-01T00:00:00Z'};
    fields.status={stringValue:'approved'};
    docs.push({collection:'budgetApprovalRequests',id:`test-${mode}-${String(i+1).padStart(4,'0')}`,fields});
  }
  await emulatorRequest(`/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,{method:'DELETE'});
  for(const actor of ['a','b']) {
    const email=`budget-${actor}@chula.ac.th`;
    const response=await fetch(`http://127.0.0.1:${PORTS.auth}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-budget-codes`,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'Local-budget-test-123!',returnSecureToken:true})
    });
    const result=await response.json();
    if(!response.ok&&result.error?.message!=='EMAIL_EXISTS')throw Error('Cannot create emulator test account');
    docs.push({collection:'staffProfiles',id:email,fields:fieldsOf({email,role:'0',allowedPages:['budget-approval-staff']})});
  }
  for(let i=0;i<docs.length;i+=200) {
    await emulatorRequest(`${documentsPath}:commit`,{method:'POST',body:{writes:docs.slice(i,i+200).map(doc=>({update:{name:`projects/${PROJECT}/databases/(default)/documents/${doc.collection}/${doc.id}`,fields:doc.fields}}))}});
  }
  return {mode,originalRequests:snapshot.collections.budgetApprovalRequests.length,addedRequests:count,totalRequests:snapshot.collections.budgetApprovalRequests.length+count,copiedAt:snapshot.copiedAt,years:Object.keys(snapshot.sheets)};
}
export async function requests() {
  const docs=[];let pageToken='';
  do {
    const result=await emulatorRequest(`${documentsPath}/budgetApprovalRequests?pageSize=300${pageToken?'&pageToken='+encodeURIComponent(pageToken):''}`);
    docs.push(...(result.documents||[]).map(doc=>({id:doc.name.split('/').at(-1),...dataOf(doc)})));
    pageToken=result.nextPageToken||'';
  }while(pageToken);
  return docs;
}
