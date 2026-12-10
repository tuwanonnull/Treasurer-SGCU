/* Test-only bridge: real Firestore REST rules, synthetic local identities. No Admin token. */
const labParams=new URLSearchParams(location.search);
const labRole=labParams.get('role')||'public';
const labUser=labRole==='public'?null:{uid:labRole,email:labRole+'@chula.ac.th',displayName:labRole};
const labProject='demo-organization-rehearsal';
const labDatabase=`projects/${labProject}/databases/(default)/documents`;
function labToken(){if(window.__organizationRehearsalAuthToken)return window.__organizationRehearsalAuthToken;const now=Math.floor(Date.now()/1000);return [{alg:'none',typ:'JWT'},{aud:labProject,iss:`https://securetoken.google.com/${labProject}`,sub:labUser.uid,user_id:labUser.uid,email:labUser.email,email_verified:true,iat:now,exp:now+3600,firebase:{sign_in_provider:'google.com'}}].map(v=>btoa(JSON.stringify(v)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')).join('.')+'.';}
const encode=v=>v===null?{nullValue:null}:v instanceof Date?{timestampValue:v.toISOString()}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:typeof v==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).map(([k,x])=>[k,encode(x)]))}}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?(Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}):{stringValue:String(v)};
const decode=v=>'timestampValue'in v?new Date(v.timestampValue):'mapValue'in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,decode(x)])):'arrayValue'in v?(v.arrayValue.values||[]).map(decode):'integerValue'in v?Number(v.integerValue):'nullValue'in v?null:Object.values(v)[0];
async function labRequest(path,body){const res=await fetch('/firestore'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(labUser?{Authorization:'Bearer '+labToken()}:{})},...(body?{body:JSON.stringify(body)}:{})});if(res.status===404)return null;if(!res.ok)throw Error('Firestore permission/request error '+res.status);return res.json();}
const doc=(_db,...parts)=>({path:parts.join('/'),id:parts.at(-1)});
const snapshot=d=>({id:d?.name.split('/').at(-1),exists:()=>!!d,data:()=>Object.fromEntries(Object.entries(d?.fields||{}).map(([k,v])=>[k,decode(v)]))});
const collection=(_db,path)=>({path});
async function getDocs(ref){const parts=ref.path.split('/'),id=parts.pop(),parent=parts.join('/');const constraints=ref.constraints||[];const filters=constraints.filter(x=>x.kind==='where').map(x=>({fieldFilter:{field:{fieldPath:x.key},op:({'==':'EQUAL','in':'IN','array-contains':'ARRAY_CONTAINS'}[x.op]||'EQUAL'),value:encode(x.value)}}));const q={from:[{collectionId:id}],...(filters.length?{where:filters.length===1?filters[0]:{compositeFilter:{op:'AND',filters}}}:{}),...(constraints.find(x=>x.kind==='limit')?{limit:constraints.find(x=>x.kind==='limit').value}:{})};const rows=await labRequest((parent?'/'+parent:'')+':runQuery',{structuredQuery:q});const docs=(rows||[]).filter(x=>x.document).map(x=>snapshot(x.document));return {docs,forEach:fn=>docs.forEach(fn),size:docs.length};}
function write(ref,data,options={}){const fields={},transforms=[];for(const [k,v] of Object.entries(data)){if(v&&v.__serverTimestamp)transforms.push({fieldPath:k,setToServerValue:'REQUEST_TIME'});else if(v!==undefined)fields[k]=encode(v);}return {update:{name:labDatabase+'/'+ref.path,fields},...(options.merge?{updateMask:{fieldPaths:Object.keys(fields)}}:{}),...(transforms.length?{updateTransforms:transforms}:{})};}
const setDoc=(ref,data,options)=>labRequest(':commit',{writes:[write(ref,data,options)]});
const addDoc=async(ref,data)=>{const target=doc(null,ref.path,crypto.randomUUID());await setDoc(target,data);return target;};
window.sgcuFirestore={db:{},doc,collection,getDocs,getDoc:async ref=>snapshot(await labRequest('/'+ref.path)),setDoc,addDoc,serverTimestamp:()=>({__serverTimestamp:true}),query:(ref,...constraints)=>({...ref,constraints}),where:(key,op,value)=>({kind:'where',key,op,value}),limit:value=>({kind:'limit',value}),writeBatch:()=>{const writes=[];return {set:(ref,data,options)=>writes.push(write(ref,data,options)),commit:()=>labRequest(':commit',{writes})};}};
window.sgcuAuth={auth:{currentUser:labUser,app:{options:{projectId:labProject}}}};
if(labUser)labUser.getIdToken=async()=>labToken();
if(labParams.get('budgetHttp')==='1')window.sgcuMeetingEmulator=true;

const SGCU_APP_CONFIG={firestore:{organizationLayout:'grouped-v1',collections:{}},cache:{keys:{ORG_FILTERS:'sgcu_cache_org_filters'}}};
const CACHE_KEYS=SGCU_APP_CONFIG.cache.keys;
let orgFilters=[];
const staffAuthUser=['head','staff'].includes(labRole)?{email:labUser.email,role:labRole==='head'?'0':'1',headAcademicYears:labRole==='head'?['2568','2569']:[]}:null;
const getKnownOrganizationFilters=()=>orgFilters;
const setCache=(key,data)=>localStorage.setItem(key,JSON.stringify({data}));
window.sgcuFirestore.updateDoc=(ref,data)=>labRequest(':commit',{writes:[{...write(ref,data,{merge:true}),currentDocument:{exists:true}}]});
window.sgcuFirestore.deleteDoc=ref=>labRequest(':commit',{writes:[{delete:labDatabase+'/'+ref.path}]});
window.sgcuFirestore.onSnapshot=(ref,next,error)=>{
 let stopped=false,last='';
 const read=async()=>{try{const value=ref.id?await window.sgcuFirestore.getDoc(ref):await getDocs(ref),key=JSON.stringify(value.docs?value.docs.map(d=>[d.id,d.data()]):value.data());if(!stopped&&key!==last){last=key;next(value);}}catch(e){if(!stopped)error?.(e);}};
 read();const timer=setInterval(read,600);return ()=>{stopped=true;clearInterval(timer);};
};
window.sgcuFirestore.orderBy=(key,direction)=>({kind:'orderBy',key,direction});
const renderListEmptyState=title=>`<p>${title}</p>`;
const isStaffAuthenticated=()=>['head','staff'].includes(labRole);
const isHeadStaff=()=>labRole==='head';
const toPreviewUrl=v=>v;
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const getAcademicYearNow=()=> '2569';
