import {MAX_ATOMIC_ROUND_REQUESTS} from '../../functions/budget-rounds.js';
import {deriveBorrowAcademicYears,deriveBudgetAcademicYears,deriveAnnualServiceYears} from '../../functions/borrow-year-access.js';
const year=v=>typeof v==='string'&&/^25\d{2}$/.test(v)?v:'';
const codedYear=code=>/^SGCU(\d{2})[.]10[.]\d{2}[.]\d{2}-\d{3,}$/.exec(code||'')?.[1];
const positionsOf=p=>Array.isArray(p.positions)&&p.positions.length?p.positions:p.positionCode?[{...(p.active===false?{active:false}:{}),...(p.revoked===true?{revoked:true}:{}),...(p.revokedAt?{revokedAt:p.revokedAt}:{}),code:p.positionCode,name:p.position,academicYear:p.academicYear,allowedPages:p.allowedPages||[]}]:[];
const pickupYear=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '';const date=new Date(value+'T00:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return '';const [y,m]=value.split('-').map(Number);return year(String(y+(m>=6?543:542)));};
const same=(a,b)=>Array.isArray(a)&&JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
export function auditAnnualAccess(collections,{complete=true}={}){
 complete=complete&&['staffProfiles','staffApplications','organizationRepresentativeApplications','borrowProjects','borrowAssetRequests','budgetApprovalRequests','budgetApprovalSettings','budgetMeetings','budgetMeetingPolls'].every(name=>Array.isArray(collections[name]));
 const issues=[],plans=[],counts=Object.fromEntries(Object.entries(collections).map(([k,v])=>[k,v.length]));
 const rows=name=>collections[name]||[],add=(collection,doc,code,details={})=>issues.push({collection,id:doc.id,code,...details});
 const settings=rows('budgetApprovalSettings').find(d=>d.id==='global')?.data||{};
 const rounds=settings.budgetActiveRounds?.length?settings.budgetActiveRounds:settings.currentBudgetRoundId?[{id:settings.currentBudgetRoundId,year:settings.budgetRoundYear}]:[];
 const roundMap=new Map(rounds.map(r=>[r.id,r]));
 for(const doc of rows('staffProfiles')){
  const p=doc.data,positions=positionsOf(p);let valid=true;
  if(p.positions!==undefined&&!Array.isArray(p.positions)){add('staffProfiles',doc,'staff-positions-invalid');valid=false;}
  if(!positions.length&&(p.role||p.position)&&p.active!==false&&p.disabled!==true&&p.systemPosition?.id!=='system-admin'){add('staffProfiles',doc,'staff-assignment-year-missing');valid=false;}
  for(const [index,position] of positions.entries()){
   if(!position||typeof position!=='object'||Array.isArray(position)){add('staffProfiles',doc,'staff-position-invalid',{positionIndex:index});valid=false;continue;}
   if(position.active===false||position.revoked||position.revokedAt)continue;
   const code=codedYear(position.code||position.positionCode),explicit=year(position.academicYear),encoded=code?'25'+code:'';
   if(position.academicYear&&!explicit||explicit&&encoded&&explicit!==encoded){add('staffProfiles',doc,'staff-year-conflict',{positionIndex:index});valid=false;}
   else if(!explicit&&!encoded){add('staffProfiles',doc,'staff-assignment-year-missing',{positionIndex:index});valid=false;}
  }
  if(valid){const grants={borrowAcademicYears:deriveBorrowAcademicYears(positions),budgetAcademicYears:deriveBudgetAcademicYears(positions),headAcademicYears:deriveAnnualServiceYears(positions)};
   if(Object.entries(grants).some(([field,value])=>!same(p[field],value)))plans.push({collection:'staffProfiles',id:doc.id,action:'backfill-derived-grants',fields:grants});}
 }
 for(const collection of ['staffApplications','organizationRepresentativeApplications'])for(const doc of rows(collection)){
  const d=doc.data,encoded=codedYear(d.approvedPositionCode),explicitAlias=year(d.representativeAcademicYear||d.schoolYear);
  if(year(d.academicYear)){if(encoded&&d.academicYear!=='25'+encoded)add(collection,doc,'application-year-conflict',{status:d.status||''});continue;}
  add(collection,doc,'application-year-missing',{status:d.status||'',...(explicitAlias||encoded?{candidateYear:explicitAlias||'25'+encoded,evidence:explicitAlias?'explicit-year-alias':'approved-position-code'}:{})});
 }
 const projects=new Map(rows('borrowProjects').map(d=>[d.id,d.data]));
 for(const doc of rows('borrowProjects'))if(!year(doc.data.academicYear))add('borrowProjects',doc,'project-year-missing');
 for(const doc of rows('borrowAssetRequests')){
  const d=doc.data,stored=year(d.academicYear);
  if(d.borrowProjectId){if(!stored){const candidate=year(projects.get(d.borrowProjectId)?.academicYear);add('borrowAssetRequests',doc,'linked-borrow-year-missing',{...(candidate?{candidateYear:candidate,evidence:'linked-project-requires-review'}:{})});}}
  else {const expected=pickupYear(d.pickupDate);if(!expected)add('borrowAssetRequests',doc,'pickup-date-invalid');else if(stored!==expected)add('borrowAssetRequests',doc,'borrow-pickup-year-mismatch',{candidateYear:expected,evidence:'pickup-date'});}
 }
 for(const doc of rows('budgetApprovalRequests')){
  const d=doc.data,primary=year(d.budgetRoundYear),alias=year(d.academicYear),roundYear=year(roundMap.get(d.budgetRoundId)?.year);
  if(Object.hasOwn(d,'budgetRoundYear')&&!primary||Object.hasOwn(d,'academicYear')&&!alias)add('budgetApprovalRequests',doc,'budget-year-invalid');
  else if(!primary&&!alias)add('budgetApprovalRequests',doc,'budget-year-missing',{...(roundYear?{candidateYear:roundYear,evidence:'budget-round-requires-review'}:{})});
  else if(primary&&alias&&primary!==alias||roundYear&&(primary||alias)!==roundYear)add('budgetApprovalRequests',doc,'budget-year-conflict');
 }
 for(const r of rounds){
  if(!year(r.year||r.budgetRoundYear))add('budgetApprovalSettings',{id:r.id},'round-year-missing');
  const n=rows('budgetApprovalRequests').filter(d=>d.data.budgetRoundId===r.id).length;
  if(n>MAX_ATOMIC_ROUND_REQUESTS)add('budgetApprovalSettings',{id:r.id},'large-round-workflow-required',{requestCount:n});
 }
 const meetings=new Map(rows('budgetMeetings').map(d=>[d.id,d.data]));
 for(const doc of rows('budgetMeetings'))if(!year(doc.data.academicYear)){
  const candidate=year(roundMap.get(doc.data.budgetRoundId)?.year);
  add('budgetMeetings',doc,'meeting-year-missing',{status:doc.data.status||'',...(candidate?{candidateYear:candidate,evidence:'budget-round-requires-review'}:{})});
 }
 for(const doc of rows('budgetMeetingPolls')){
  const d=doc.data,stored=year(d.academicYear),linked=year(meetings.get(d.meetingId)?.academicYear);
  if(!stored)add('budgetMeetingPolls',doc,'poll-year-missing',{status:d.status||'',...(linked?{candidateYear:linked,evidence:'linked-meeting-requires-review'}:{})});
  else if(linked&&stored!==linked)add('budgetMeetingPolls',doc,'poll-meeting-year-conflict');
 }
 const byCode={};for(const issue of issues)byCode[issue.code]=(byCode[issue.code]||0)+1;
 return {mode:'read-only',complete,ready:complete&&!issues.length&&!plans.length,counts,summary:{reviewIssues:issues.length,grantBackfills:plans.length,byCode},issues,plans};
}
