import {serveAcceptanceSite} from './acceptance-site.mjs';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8293'||process.env.GCLOUD_PROJECT!=='demo-budget-meeting')throw Error('Run npm run preview:acceptance with its dedicated local emulator');
const root=fileURLToPath(new URL('../../',import.meta.url)),children=[];let stopping=false;
function stop(code=0){if(stopping)return;stopping=true;for(const child of children)child.kill('SIGTERM');server.close();process.exitCode=code;}
const server=http.createServer(async(req,res)=>{
 if(!['/acceptance','/acceptance.js'].includes(req.url))return serveAcceptanceSite(req,res);
 if(req.method!=='GET'){res.writeHead(405);res.end();return;}
 try{const file=req.url==='/acceptance'?'acceptance-preview.html':'acceptance-preview.js';res.writeHead(200,{'Content-Type':req.url==='/acceptance'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; frame-src http://127.0.0.1:4301 http://127.0.0.1:4302 http://127.0.0.1:4303; connect-src 'none'; img-src 'self' data:"});res.end(await readFile(new URL(file,import.meta.url)));}catch{res.writeHead(500);res.end('Preview unavailable');}
});
server.on('error',error=>{console.error(error.message);stop(1)});
for(const [file,port] of [['serve-system-admin-preview.mjs',4301],['serve-academic-years-preview.mjs',4302],['serve-staff-years-preview.mjs',4303]]){
 const child=spawn(process.execPath,['tools/preview/'+file],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'inherit'});children.push(child);
 child.on('error',error=>{console.error(error.message);stop(1)});child.on('exit',()=>{if(!stopping){console.error('Preview service stopped: '+file);stop(1)}});
}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>stop());
async function ready(port){for(let attempt=0;attempt<40&&!stopping;attempt++){try{const r=await fetch(`http://127.0.0.1:${port}/`,{signal:AbortSignal.timeout(1000)});if(r.ok)return;}catch{}await new Promise(resolve=>setTimeout(resolve,250));}throw Error('Preview did not start on port '+port);}
try{await Promise.all([4301,4302,4303].map(ready));if(!stopping)server.listen(4300,'127.0.0.1',()=>console.log('Acceptance test hub ready: http://127.0.0.1:4300/'));}catch(error){console.error(error.message);stop(1)}
