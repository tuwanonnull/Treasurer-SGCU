/* A page chooses its identity/personnel paths once; missing configuration stays legacy. */
(() => {
 const config=typeof SGCU_APP_CONFIG==='object'?SGCU_APP_CONFIG:{};
 const paths={
  "userProfiles": "identity/main/users",
  "authEmailAccess": "identity/main/emailAccess",
  "authAccessRequests": "identity/main/accessRequests",
  "systemAccess": "identity/main/accessConfiguration",
  "systemAdminGrants": "identity/main/administrators",
  "systemAdminInvitations": "identity/main/adminInvitations",
  "projectSystemAdmins": "identity/main/legacyProjectAdministrators",
  "staffProfiles": "personnel/main/legacyProfiles",
  "staffAccounts": "personnel/main/staffAccounts",
  "staffApplications": "personnel/main/staffApplications",
  "staffPositionCatalog": "personnel/main/positionCatalog",
  "staffPositionCodeCounters": "personnel/main/counters",
  "staffRetentionNotices": "personnel/main/renewalNotices"
};
 const selected={...config.firestore?.peopleLayouts};
 const collection=key=>selected[paths[key]?.split('/')[0]]==='grouped-v1'?paths[key]:(config.firestore?.collections?.[key]||key);
 globalThis.sgcuPeopleLayout={collection,grouped:cohort=>selected[cohort]==='grouped-v1'};
 if(config.firestore){config.firestore.collections ||= {};for(const key of Object.keys(paths))config.firestore.collections[key]=collection(key);}
})();
