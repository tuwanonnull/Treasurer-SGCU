// Pure release policy. No deployment, credentials or remote writes.
import vm from 'node:vm';
import {MIGRATION_COHORTS} from '../../functions/migration-runtime.js';
export const RELEASE_FUNCTIONS=['projectLiveApi','projectLiveBackup','authDirectory','systemAdmins','staffYears','academicYears','budgetRequests','budgetRounds','sendMeetingReminders','pushConfig','dispatchMeetingPush','subscribePush','unsubscribePush','testPush','syncStaffAccounts'].sort();
export const RELEASE_STAGES={bootstrap:{epoch:0,layout:'legacy'},managed:{epoch:1,layout:'legacy'},grouped:{epoch:2,layout:'grouped-v1'},rollback:{epoch:3,layout:'grouped-v1'}};
export function releaseConfig(source,stage) {
 const chosen=RELEASE_STAGES[stage];if(!chosen)throw Error('Unknown release stage');
 const context=vm.createContext({});vm.runInContext(source,context,{timeout:1000});
 const config=context.SGCU_APP_CONFIG;
 if(!config?.firestore || config.projectLive?.enabled!==true)throw Error('Unexpected application configuration');
 const options={layoutEpoch:chosen.epoch,contentLayout:chosen.layout,organizationLayout:chosen.layout,
  serviceLayouts:Object.fromEntries(['borrowing','rooms','budget'].map(c=>[c,chosen.layout])),
  peopleLayouts:Object.fromEntries(['identity','personnel'].map(c=>[c,chosen.layout])),
  systemLayouts:Object.fromEntries(MIGRATION_COHORTS.filter(c=>!['identity','personnel','organizations','projects','borrowing','rooms','budget','content'].includes(c)).map(c=>[c,chosen.layout]))};
 const marker='globalThis.SGCU_APP_CONFIG = SGCU_APP_CONFIG;';
 if(source.split(marker).length!==2)throw Error('Configuration publication marker changed');
 return source.replace(marker,`Object.assign(SGCU_APP_CONFIG.firestore, ${JSON.stringify(options)});\n${marker}`);
}
export function releaseFunctionsIndex(source) {
 const retention=/^export\s*\{\s*retention\s*,\s*expireRetainedData\s*\}\s*from\s*["']\.\/retention-cloud\.js["'];?\s*$/gm;
 if([...source.matchAll(retention)].length!==1)throw Error('Retention export changed; review required');
 return source.replace(retention,'// Retention endpoints and scheduled deletion are excluded from this migration release.');
}
export function validateEndpoints(module) {
 const names=Object.keys(module).filter(k=>module[k]?.__endpoint).sort();
 if(JSON.stringify(names)!==JSON.stringify(RELEASE_FUNCTIONS))throw Error('Unexpected deployed function set');
 return names.map(name=>({name,region:module[name].__endpoint.region||['us-central1'],scheduled:!!module[name].__endpoint.scheduleTrigger}));
}

export function publishingPolicy(policy) {
 const chosen=RELEASE_STAGES[policy?.stage];
 if(!chosen||policy.epoch!==chosen.epoch||policy.layout!==chosen.layout||typeof policy.publishEnabled!=='boolean')throw Error('Invalid committed publishing stage');
 return {stage:policy.stage,epoch:chosen.epoch,layout:chosen.layout,publishEnabled:policy.publishEnabled};
}
