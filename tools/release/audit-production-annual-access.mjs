// Read-only production audit. No commit(), set(), update(), delete() or migration calls.
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLiveRuntime} from '../project-pilot/live-runtime.mjs';
import {auditAnnualAccess} from './annual-access-audit.mjs';
const args=process.argv.slice(2);if(args.some(a=>a!=='--firebase-cli'))throw Error('Usage: GCLOUD_PROJECT=departmentwebsite-5aec1 node tools/release/audit-production-annual-access.mjs [--firebase-cli]');
const fields={
 staffProfiles:['positions','position','positionCode','academicYear','role','allowedPages','active','disabled','systemPosition','borrowAcademicYears','budgetAcademicYears','headAcademicYears'],
 staffApplications:['academicYear','approvedPositionCode','status'],
 organizationRepresentativeApplications:['academicYear','representativeAcademicYear','schoolYear','status'],
 borrowProjects:['academicYear'],borrowAssetRequests:['academicYear','borrowProjectId','pickupDate','status'],
 budgetApprovalRequests:['budgetRoundYear','academicYear','budgetRoundId','status'],
 budgetApprovalSettings:['budgetActiveRounds','currentBudgetRoundId','budgetRoundYear'],
 budgetMeetings:['academicYear','budgetRoundId','status'],budgetMeetingPolls:['academicYear','meetingId','status']
};
const runtime=createLiveRuntime({useFirebaseCli:args.includes('--firebase-cli')}),collections={};
let complete=true;
try{
 for(const [name,mask] of Object.entries(fields)){
  const docs=[];let cursor;
  while(true){let query=runtime.db.collection(name).select(...mask).orderBy('__name__').limit(500);if(cursor)query=query.startAfter(cursor);
   const snapshot=await query.get();for(const doc of snapshot.docs)docs.push({id:doc.id,data:doc.data()});
   if(snapshot.size<500)break;if(docs.length>=20000){complete=false;break;}cursor=snapshot.docs.at(-1);
  }
  collections[name]=docs;console.log(JSON.stringify({readCollection:name,count:docs.length}));
 }
 const report={...auditAnnualAccess(collections,{complete}),project:'departmentwebsite-5aec1',readCompletedAt:new Date().toISOString(),consistency:'Collections paginated independently; re-read documents transactionally before any future write.'};
 const root=fileURLToPath(new URL('../../',import.meta.url)),dir=path.join(root,'.local/annual-access-release');await mkdir(dir,{recursive:true,mode:0o700});
 const file=path.join(dir,'audit-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');await writeFile(file,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({mode:report.mode,complete:report.complete,ready:report.ready,counts:report.counts,summary:report.summary,report:file}));
}finally{await runtime.close();}
