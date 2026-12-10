// Run only after merging to main. Never substitute execution/deployment time for the merge date.
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,applicationDefault}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const args=process.argv.slice(2),apply=args.includes('--apply');
const value=name=>args[args.indexOf(name)+1];
const main=args.includes('--main-ref')?value('--main-ref'):'origin/main';
if(!['main','origin/main'].includes(main))throw Error('Use main or origin/main');
const project=args.includes('--project')?value('--project'):'';
if(!project)throw Error('Specify --project PROJECT_ID; preview is the default, --apply initializes settings');
const history=execFileSync('git',['log',main,'--first-parent','--reverse','--format=%H %cI','--','functions/retention-policy.js'],{encoding:'utf8'}).trim();
const first=history.split('\n')[0];if(!first)throw Error('Retention policy has not reached main yet');
const [commit,date]=first.split(' '),legacyStartedAt=new Date(date);
if(!Number.isFinite(legacyStartedAt.getTime()))throw Error('Missing merge timestamp');
const config={version:1,mode:'preview',legacyStartedAt,mainCommit:commit};
console.log(JSON.stringify({project,apply,...config},null,2));
if(apply){
 initializeApp({credential:applicationDefault(),projectId:project});
 const db=getFirestore();
 await db.runTransaction(async tx=>{const ref=db.collection('retentionSettings').doc('policy');const old=await tx.get(ref);if(old.exists){if(old.data().mainCommit!==commit)throw Error('Existing anchor differs; never reset automatically');console.log('Existing immutable anchor preserved');return;}tx.create(ref,config);});
 console.log('Initialized in preview mode. Review before enabling deletion in the admin panel.');
}
