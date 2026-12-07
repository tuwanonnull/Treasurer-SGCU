import {readFile} from 'node:fs/promises';
import {createLiveRuntime} from '../project-pilot/live-runtime.mjs';
import {applyReviewedYears} from '../release/apply-reviewed-years.mjs';
const args=process.argv.slice(2);
if(args.some(arg=>!['--apply','--firebase-cli'].includes(arg)))throw Error('Only --apply and --firebase-cli supported');
const plan=JSON.parse(await readFile(new URL('../../.local/annual-access-release/reviewed-year-patches.json',import.meta.url),'utf8'));
if(plan.project!=='departmentwebsite-5aec1')throw Error('Unexpected plan project');
const runtime=createLiveRuntime({useFirebaseCli:args.includes('--firebase-cli')});
try{console.log(JSON.stringify(await applyReviewedYears(runtime.db,plan,{apply:args.includes('--apply')})));}
finally{await runtime.close();}
