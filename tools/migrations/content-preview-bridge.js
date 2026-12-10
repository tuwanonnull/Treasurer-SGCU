/* Test-only bridge: real Firestore REST rules, synthetic local identities. No Admin token. */
const labParams=new URLSearchParams(location.search);
const labRole=labParams.get('role')||'public';
const labUser=labRole==='public'?null:{uid:labRole,email:labRole+'@chula.ac.th',displayName:labRole};
const labProject='demo-content-rehearsal';
const labDatabase=`projects/${labProject}/databases/(default)/documents`;
function labToken(){const now=Math.floor(Date.now()/1000);return [{alg:'none',typ:'JWT'},{aud:labProject,iss:`https://securetoken.google.com/${labProject}`,sub:labUser.uid,user_id:labUser.uid,email:labUser.email,email_verified:true,iat:now,exp:now+3600,firebase:{sign_in_provider:'google.com'}}].map(v=>btoa(JSON.stringify(v)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')).join('.')+'.';}
const encode=v=>v===null?{nullValue:null}:v instanceof Date?{timestampValue:v.toISOString()}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:typeof v==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>[k,encode(x)]))}}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?(Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}):{stringValue:String(v)};
const decode=v=>'timestampValue'in v?new Date(v.timestampValue):'mapValue'in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,decode(x)])):'arrayValue'in v?(v.arrayValue.values||[]).map(decode):'integerValue'in v?Number(v.integerValue):'nullValue'in v?null:Object.values(v)[0];
async function labRequest(path,body){const res=await fetch('/firestore'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(labUser?{Authorization:'Bearer '+labToken()}:{})},...(body?{body:JSON.stringify(body)}:{})});if(res.status===404)return null;if(!res.ok)throw Error('Firestore permission/request error '+res.status);return res.json();}
const doc=(_db,...parts)=>({path:parts.join('/'),id:parts.at(-1)});
const snapshot=d=>({id:d?.name.split('/').at(-1),exists:()=>!!d,data:()=>Object.fromEntries(Object.entries(d?.fields||{}).map(([k,v])=>[k,decode(v)]))});
const collection=(_db,path)=>({path});
async function getDocs(ref){const parts=ref.path.split('/'),id=parts.pop(),parent=parts.join('/');const constraints=ref.constraints||[];const filters=constraints.filter(x=>x.kind==='where').map(x=>({fieldFilter:{field:{fieldPath:x.key},op:'EQUAL',value:encode(x.value)}}));const q={from:[{collectionId:id}],...(filters.length?{where:filters.length===1?filters[0]:{compositeFilter:{op:'AND',filters}}}:{}),...(constraints.find(x=>x.kind==='limit')?{limit:constraints.find(x=>x.kind==='limit').value}:{})};const rows=await labRequest((parent?'/'+parent:'')+':runQuery',{structuredQuery:q});const docs=(rows||[]).filter(x=>x.document).map(x=>snapshot(x.document));return {docs,forEach:fn=>docs.forEach(fn),size:docs.length};}
function write(ref,data,options={}){const fields={},transforms=[];for(const [k,v] of Object.entries(data)){if(v&&v.__serverTimestamp)transforms.push({fieldPath:k,setToServerValue:'REQUEST_TIME'});else if(v!==undefined)fields[k]=encode(v);}return {update:{name:labDatabase+'/'+ref.path,fields},...(options.merge?{updateMask:{fieldPaths:Object.keys(fields)}}:{}),...(transforms.length?{updateTransforms:transforms}:{})};}
const setDoc=(ref,data,options)=>labRequest(':commit',{writes:[write(ref,data,options)]});
const addDoc=async(ref,data)=>{const target=doc(null,ref.path,crypto.randomUUID());await setDoc(target,data);return target;};
window.sgcuFirestore={db:{},doc,collection,getDocs,getDoc:async ref=>snapshot(await labRequest('/'+ref.path)),setDoc,addDoc,serverTimestamp:()=>({__serverTimestamp:true}),query:(ref,...constraints)=>({...ref,constraints}),where:(key,op,value)=>({kind:'where',key,op,value}),limit:value=>({kind:'limit',value}),writeBatch:()=>{const writes=[];return {set:(ref,data,options)=>writes.push(write(ref,data,options)),commit:()=>labRequest(':commit',{writes})};}};
window.sgcuAuth={auth:{currentUser:labUser}};
const SGCU_APP_CONFIG={firestore:{contentLayout:labParams.get('layout')==='legacy'?'legacy':'grouped-v1',collections:{}},cache:{keys:{NEWS:'sgcu_cache_news',DOWNLOADS:'sgcu_cache_downloads'}},sheets:{}};
const CACHE_KEYS=SGCU_APP_CONFIG.cache.keys,NEWS_SHEET_CSV='',DOWNLOAD_SHEET='';
let newsItems=[];
const newsListEl=document.getElementById('newsList'),newsListSkeletonEl=null,homeNewsSkeletonEl=null;
const getCache=(key)=>{try{return JSON.parse(localStorage.getItem(key)||'null')?.data||null;}catch{return null;}};
const setCache=(key,data)=>localStorage.setItem(key,JSON.stringify({ts:Date.now(),data}));
const renderListEmptyState=(title)=>`<p class="empty">${title}</p>`;
const clearLoadError=()=>{},recordLoadError=()=>{},markLoaderStep=()=>{};
const setInlineError=(el,text)=>{if(el)el.textContent=text;};
const renderLoadState=(el,_type,text)=>{if(el)el.textContent=text;};
const toDateObject=v=>v instanceof Date?v:new Date(v);
const isStaffAuthenticated=()=>['staff','head'].includes(labRole);
const isHeadStaff=()=>labRole==='head';
const toPreviewUrl=v=>v,toDownloadUrl=v=>v;
