import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import {ROOT,LOCAL,PROJECT,PORTS} from './shared.mjs';
import {seed,readSnapshot} from './seed.mjs';
import {serve} from './server.mjs';
await readSnapshot();await fs.access(path.join(LOCAL,'vendor/firebase-firestore.js'));
for(const port of Object.values(PORTS))await new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(port,'127.0.0.1',()=>s.close(resolve));});
const build=spawnSync(process.execPath,['tools/build/build-static.mjs'],{cwd:ROOT,stdio:'inherit'});if(build.status!==0)process.exit(1);
const config=path.join(LOCAL,'firebase.json');
await fs.writeFile(config,JSON.stringify({firestore:{rules:path.join(ROOT,'firestore.rules')},emulators:{auth:{host:'127.0.0.1',port:PORTS.auth},firestore:{host:'127.0.0.1',port:PORTS.firestore},hub:{host:'127.0.0.1',port:PORTS.hub},logging:{host:'127.0.0.1',port:PORTS.logging},ui:{enabled:false},singleProjectMode:true}}));
const emulator=spawn('firebase',['emulators:start','--only','auth,firestore','--project',PROJECT,'--config',config],{cwd:LOCAL,stdio:'inherit',env:{...process.env,JAVA_TOOL_OPTIONS:'-Duser.language=en -Duser.country=US'}});
let server,closing=false;
function stop(code=0){if(closing)return;closing=true;server?.close();emulator.kill('SIGTERM');setTimeout(()=>process.exit(code),1000);}
process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());emulator.on('exit',code=>{if(!closing)stop(code||1);});
try{
  let ready=false;
  for(let i=0;i<90;i++){
    try{await Promise.all([fetch(`http://127.0.0.1:${PORTS.auth}/`),fetch(`http://127.0.0.1:${PORTS.firestore}/`)]);ready=true;break;}catch{}
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!ready)throw Error('Emulator startup timeout');
  server=await serve(await seed('candidates'));
}catch(error){console.error(error.message);stop(1);}
