// Planning only. No SDK, credentials, network or database writes.
// Exact document patterns deliberately reject unknown subcollections.
export const layoutVersion = 1;
export const domains = ['identity','personnel','organizations','projects','services','content','system'];
const rows = [
  ['userProfiles','identity/main/users','identity'],
  ['authEmailAccess','identity/main/emailAccess','identity'],
  ['authAccessRequests','identity/main/accessRequests','identity'],
  ['systemAccess','identity/main/accessConfiguration','identity'],
  ['systemAdminGrants','identity/main/administrators','identity'],
  ['systemAdminInvitations','identity/main/adminInvitations','identity'],
  ['projectSystemAdmins','identity/main/legacyProjectAdministrators','identity'],
  ['staffProfiles','personnel/main/legacyProfiles','personnel'],
  ['staffAccounts','personnel/main/staffAccounts','personnel'],
  ['staffApplications','personnel/main/staffApplications','personnel'],
  ['staffPositionCatalog','personnel/main/positionCatalog','personnel'],
  ['staffPositionCodeCounters','personnel/main/counters','personnel'],
  ['staffRetentionNotices','personnel/main/renewalNotices','personnel'],
  ['organizationCatalog','organizations/main/catalog','organizations'],
  ['orgStructureMembers','organizations/main/chartMembers','organizations'],
  ['organizationRepresentativeApplications','organizations/main/representativeApplications','organizations'],
  ['borrowProjects','services/borrowing/projects','borrowing'],
  ['borrowAssetCatalog','services/borrowing/assets','borrowing'],
  ['borrowAssetRequests','services/borrowing/requests','borrowing'],
  ['borrowAssetStockReservations','services/borrowing/stockReservations','borrowing'],
  ['borrowAssetRequestCounters','services/borrowing/counters','borrowing'],
  ['meetingRooms','services/rooms/catalog','rooms'],
  ['meetingRoomBookings','services/rooms/bookings','rooms'],
  ['meetingRoomHolidays','services/rooms/holidays','rooms'],
  ['budgetApprovalRequests','services/budget/requests','budget'],
  ['budgetApprovalSettings','services/budget/settings','budget'],
  ['budgetMeetings','services/budget/meetings','budget'],
  ['budgetMeetingPolls','services/budget/polls','budget'],
  ['newsItems','content/main/news','content'],
  ['downloadDocuments','content/main/documents','content'],
  ['appSettings','system/configuration/settings','configuration'],
  ['academicYears','system/configuration/academicYears','configuration'],
  ['publicCache','system/cache/entries','cache'],
  ['auditLogs','system/audit/generalEvents','audit'],
  ['systemAdminAudit','system/audit/adminEvents','audit'],
  ['staffYearAudit','system/audit/staffEvents','audit'],
  ['academicYearAudit','system/audit/academicYearEvents','audit'],
  ['projectAdminAudit','system/audit/projectEvents','audit'],
  ['budgetRequestAudit','system/audit/budgetRequestEvents','audit'],
  ['budgetRoundAudit','system/audit/budgetRoundEvents','audit'],
  ['retentionSettings','system/retention/settings','retention'],
  ['retentionRuns','system/retention/runs','retention'],
  ['retentionCursors','system/retention/cursors','retention'],
  ['retentionAudit','system/retention/audit','retention'],
  ['pushSubscriptions','system/notifications/subscriptions','notifications'],
  ['pushNotificationEvents','system/notifications/events','notifications'],
  ['pushRateLimits','system/notifications/rateLimits','notifications'],
  ['pushDeviceLocks','system/notifications/deviceLocks','notifications'],
  ['site_daily_visitors','system/analytics/dailyVisits','analytics'],
  ['site_daily_unique_visitors','system/analytics/dailyUniqueVisits','analytics'],
  ['site_page_visitors','system/analytics/pageVisits','analytics'],
  ['site_stats','system/analytics/totals','analytics'],
  ['staffAccountSyncState','system/migrations/staffAccountSyncState','migration-state'],
  ['staffAccountMigrationIssues','system/migrations/issues','migration-state'],
];
export const mappings = rows.map(([source,target,cohort])=>({source:source+'/{id}',target:target+'/{id}',cohort}));
const add=(source,target,cohort)=>mappings.push({source,target,cohort});
add('staffAccounts/{uid}/positions/{id}','personnel/main/staffAccounts/{uid}/assignments/{id}','personnel');
add('staffAccounts/{uid}/applications/{id}','personnel/main/staffAccounts/{uid}/legacyApplications/{id}','personnel');
for(const child of ['voters','participation','ballots'])add(`budgetMeetingPolls/{pollId}/${child}/{id}`,`services/budget/polls/{pollId}/${child}/{id}`,'budget');
add('site_daily_unique_visitors/{date}/browsers/{id}','system/analytics/dailyUniqueVisits/{date}/browsers/{id}','analytics');
for(const child of ['days','unique','browsers'])add(`site_page_visitors/{page}/${child}/{id}`,`system/analytics/pageVisits/{page}/${child}/{id}`,'analytics');
add('site_page_visitors/{page}/unique/{date}/browsers/{id}','system/analytics/pageVisits/{page}/unique/{date}/browsers/{id}','analytics');
add('pushRateLimits/{uid}/actions/{id}','system/notifications/rateLimits/{uid}/actions/{id}','notifications');
add('projectLiveConfig/{year}','projects/{year}/settings/runtime','projects');
// The current parent is absent; retain any future parent metadata separately.
add('projectAccess/{year}','projects/{year}/settings/legacyAccess','projects');
add('projectAccess/{year}/members/{id}','projects/{year}/members/{id}','projects');
add('projectBackupStatus/{year}','projects/{year}/backupStatus/latest','projects');
for(const root of ['projectDatasets','projectRecordDatasets']) {
  add(`${root}/{datasetId}`,'projects/{year}/datasets/{datasetId}','projects');
  for(const child of ['projects','views','audit',...(root==='projectRecordDatasets'?['codes']:[])]) {
    add(`${root}/{datasetId}/${child}/{id}`,`projects/{year}/datasets/{datasetId}/${child}/{id}`,'projects');
  }
  if(root==='projectRecordDatasets')for(const child of ['requests','followups']) {
    add(`${root}/{datasetId}/projects/{projectId}/${child}/{id}`,`projects/{year}/datasets/{datasetId}/projects/{projectId}/${child==='requests'?'changeRequests':child}/{id}`,'projects');
  }
}
export const observedDatasetYears = {'projectDatasets/year2568-initial':'2568'};
const variable = s => /^\{([A-Za-z][A-Za-z0-9]*)\}$/.exec(s)?.[1];
function segments(p) {
  if(typeof p!=='string'||!p||p.startsWith('/')||p.endsWith('/')||p.split('/').some(s=>!s||s==='.'||s==='..'))throw Error('Invalid relative path');
  return p.split('/');
}
export function mapDocument(source, {datasetYears={}}={}) {
  const parts=segments(source);
  if(parts.length%2)throw Error('Expected document path');
  const matches=[];
  for(const rule of mappings) {
    const pattern=rule.source.split('/');if(pattern.length!==parts.length)continue;
    const values={};
    if(!pattern.every((p,i)=>{const name=variable(p);if(!name)return p===parts[i];if(Object.hasOwn(values,name)&&values[name]!==parts[i])return false;values[name]=parts[i];return true;}))continue;
    if(values.datasetId) {
      values.year=datasetYears[`${parts[0]}/${values.datasetId}`];
      if(!/^25\d{2}$/.test(values.year||''))throw Error('Dataset year requires verified binding');
    }
    if(values.year&&!/^25\d{2}$/.test(values.year))throw Error('Invalid academic year');
    const target=rule.target.split('/').map(p=>{const name=variable(p);if(!name)return p;if(!values[name])throw Error('Unbound target variable');return values[name];}).join('/');
    if(target.split('/').length%2||!domains.includes(target.split('/')[0]))throw Error('Invalid target');
    matches.push({source,target,cohort:rule.cohort});
  }
  if(matches.length!==1)throw Error(matches.length?'Ambiguous mapping':'Unmapped document path');
  return matches[0];
}
export function assertUniqueTargets(entries) {
  const destinations=new Map();
  for(const entry of entries){const previous=destinations.get(entry.target);if(previous&&previous!==entry.source)throw Error('Destination collision');destinations.set(entry.target,entry.source);}
  return true;
}
