/* System cohorts are selected once at page load. */
(()=>{
 const config=typeof SGCU_APP_CONFIG==="object"?SGCU_APP_CONFIG:{};
 const paths={
  "appSettings": "system/configuration/settings",
  "academicYears": "system/configuration/academicYears",
  "publicCache": "system/cache/entries",
  "auditLogs": "system/audit/generalEvents",
  "systemAdminAudit": "system/audit/adminEvents",
  "staffYearAudit": "system/audit/staffEvents",
  "academicYearAudit": "system/audit/academicYearEvents",
  "projectAdminAudit": "system/audit/projectEvents",
  "budgetRequestAudit": "system/audit/budgetRequestEvents",
  "budgetRoundAudit": "system/audit/budgetRoundEvents",
  "retentionSettings": "system/retention/settings",
  "retentionRuns": "system/retention/runs",
  "retentionCursors": "system/retention/cursors",
  "retentionAudit": "system/retention/audit",
  "pushSubscriptions": "system/notifications/subscriptions",
  "pushNotificationEvents": "system/notifications/events",
  "pushRateLimits": "system/notifications/rateLimits",
  "pushDeviceLocks": "system/notifications/deviceLocks",
  "site_daily_visitors": "system/analytics/dailyVisits",
  "site_daily_unique_visitors": "system/analytics/dailyUniqueVisits",
  "site_page_visitors": "system/analytics/pageVisits",
  "site_stats": "system/analytics/totals",
  "staffAccountSyncState": "system/migrations/staffAccountSyncState",
  "staffAccountMigrationIssues": "system/migrations/issues"
};
 const cohorts={"appSettings": "configuration", "academicYears": "configuration", "publicCache": "cache", "auditLogs": "audit", "systemAdminAudit": "audit", "staffYearAudit": "audit", "academicYearAudit": "audit", "projectAdminAudit": "audit", "budgetRequestAudit": "audit", "budgetRoundAudit": "audit", "retentionSettings": "retention", "retentionRuns": "retention", "retentionCursors": "retention", "retentionAudit": "retention", "pushSubscriptions": "notifications", "pushNotificationEvents": "notifications", "pushRateLimits": "notifications", "pushDeviceLocks": "notifications", "site_daily_visitors": "analytics", "site_daily_unique_visitors": "analytics", "site_page_visitors": "analytics", "site_stats": "analytics", "staffAccountSyncState": "migration-state", "staffAccountMigrationIssues": "migration-state"};
 const selected={...config.firestore?.systemLayouts};
 const original={...config.firestore?.collections};
 const collection=key=>selected[cohorts[key]]==="grouped-v1"?paths[key]:(original[key]||key);
 globalThis.sgcuSystemLayout={collection,selected:cohort=>Object.hasOwn(selected,cohort),grouped:cohort=>selected[cohort]==="grouped-v1"};
 if(config.firestore){config.firestore.collections ||= {};for(const key of Object.keys(paths))if(Object.hasOwn(selected,cohorts[key]))config.firestore.collections[key]=collection(key);}
})();
