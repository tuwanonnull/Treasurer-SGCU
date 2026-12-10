import {createHash} from 'node:crypto';
import {mapDocument,assertUniqueTargets,layoutVersion} from './database-layout.mjs';

export const jsonText = (value,space) => JSON.stringify(value,(_key,v)=>Object.is(v,-0)?'-0':v,space);
export const canonical = value => jsonText(sort(value));
function sort(value) {
  if(Array.isArray(value))return value.map(sort);
  if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,sort(value[k])]));
  return value;
}
export const digest = value => createHash('sha256').update(canonical(value)).digest('hex');
// REST may omit empty map/array fields and normalize timestamp fractional digits.
// Compare Firestore values rather than differences in protobuf JSON spelling.
export const fieldDigest = fields => digest(Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,normalizeValue(v)])));
function normalizeValue(v) {
  if('mapValue'in v)return {mapValue:{fields:Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,normalizeValue(x)]))}};
  if('arrayValue'in v)return {arrayValue:{values:(v.arrayValue.values||[]).map(normalizeValue)}};
  if('timestampValue'in v)return {timestampValue:v.timestampValue.replace(/(?:\.(\d+))?Z$/,(_m,f)=>'.'+(f||'').padEnd(9,'0')+'Z')};
  if('nullValue'in v)return {nullValue:null};
  if('geoPointValue'in v)return {geoPointValue:{latitude:v.geoPointValue.latitude??0,longitude:v.geoPointValue.longitude??0}};
  return v;
}
const fail=(ok,message)=>{if(!ok)throw Error(message);};
export function validPath(p) {
  fail(typeof p==='string'&&p.length>0&&!p.startsWith('/')&&!p.endsWith('/')&&p.split('/').length%2===0&&p.split('/').every(s=>s&&s!=='.'&&s!=='..'),'Invalid document path');return p;
}
export function databaseName(project) {
  fail(/^[a-z][a-z0-9-]{4,62}$/.test(project),'Invalid project');return `projects/${project}/databases/(default)`;
}
export function parseReference(ref) {
  const match=/^(projects\/[a-z][a-z0-9-]+\/databases\/[^/]+)\/documents\/(.+)$/.exec(ref||'');
  fail(match,'Invalid reference');validPath(match[2]);return {database:match[1],path:match[2]};
}
export function validateFields(fields) {
  fail(fields&&typeof fields==='object'&&!Array.isArray(fields),'Invalid fields');
  for(const value of Object.values(fields))validateValue(value);
}
function validateValue(value) {
  fail(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===1,'Invalid typed value');
  const [type,v]=Object.entries(value)[0];
  switch(type) {
    case 'nullValue':fail(v===null||v==='NULL_VALUE','Invalid null');break;
    case 'booleanValue':fail(typeof v==='boolean','Invalid boolean');break;
    case 'stringValue':fail(typeof v==='string','Invalid string');break;
    case 'integerValue':fail(typeof v==='string'&&/^-?\d+$/.test(v)&&BigInt(v)>=-(2n**63n)&&BigInt(v)<2n**63n,'Invalid int64');break;
    case 'doubleValue':fail((typeof v==='number'&&Number.isFinite(v))||['NaN','Infinity','-Infinity','-0'].includes(v),'Invalid double');break;
    case 'timestampValue':fail(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/.test(v)&&Number.isFinite(Date.parse(v)),'Invalid timestamp');break;
    case 'bytesValue':fail(typeof v==='string'&&Buffer.from(v,'base64').toString('base64')===v,'Invalid bytes');break;
    case 'referenceValue':parseReference(v);break;
    case 'geoPointValue':fail(v&&Object.keys(v).every(k=>['latitude','longitude'].includes(k))&&Number.isFinite(v.latitude??0)&&Math.abs(v.latitude??0)<=90&&Number.isFinite(v.longitude??0)&&Math.abs(v.longitude??0)<=180,'Invalid geopoint');break;
    case 'arrayValue':fail(v&&Object.keys(v).every(k=>k==='values')&&Array.isArray(v.values||[]),'Invalid array');(v.values||[]).forEach(validateValue);break;
    case 'mapValue':fail(v&&Object.keys(v).every(k=>k==='fields'),'Invalid map');validateFields(v.fields||{});break;
    default:throw Error('Unsupported Firestore type');
  }
}
export function sealBackup({project,roots,documents,missingParents=[],startedAt,finishedAt}) {
  const payload={format:'sgcu-firestore-typed-v1',database:databaseName(project),roots:[...roots].sort(),startedAt,finishedAt,consistentSnapshot:false,documents:[...documents].sort((a,b)=>a.path.localeCompare(b.path)),missingParents:[...missingParents].sort()};
  const backup={payload,checksum:digest(payload)};validateBackup(backup);return backup;
}
export function validateBackup(backup) {
  fail(backup?.payload?.format==='sgcu-firestore-typed-v1'&&backup.checksum===digest(backup.payload),'Backup checksum/format mismatch');
  const p=backup.payload;fail(/^projects\/[a-z][a-z0-9-]+\/databases\/\(default\)$/.test(p.database),'Invalid backup database');
  fail(Array.isArray(p.roots)&&p.roots.length>0&&p.roots.every(r=>typeof r==='string'&&r&&!r.includes('/'))&&new Set(p.roots).size===p.roots.length,'Invalid export roots');
  fail(Array.isArray(p.documents)&&Array.isArray(p.missingParents),'Invalid backup records');
  const seen=new Set();
  for(const doc of p.documents) {
    validPath(doc.path);fail(p.roots.includes(doc.path.split('/')[0])&&!seen.has(doc.path),'Duplicate/out-of-scope document');seen.add(doc.path);
    validateFields(doc.fields);validateValue({timestampValue:doc.updateTime});validateValue({timestampValue:doc.createTime});
  }
  for(const parent of p.missingParents){validPath(parent);fail(p.roots.includes(parent.split('/')[0])&&!seen.has(parent),'Invalid missing parent');seen.add(parent);}
  return backup;
}
function transformReferences(fields,convert) {
  const visit=v=>{
    if('referenceValue'in v)return {referenceValue:convert(v.referenceValue)};
    if('arrayValue'in v)return {arrayValue:{values:(v.arrayValue.values||[]).map(visit)}};
    if('mapValue'in v)return {mapValue:{fields:Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,visit(x)]))}};
    return structuredClone(v);
  };
  return Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,visit(v)]));
}
export function buildPlan(backup,{targetProject,mode='copy',cohort,datasetYears={}}) {
  validateBackup(backup);fail(['copy','restore'].includes(mode),'Invalid mode');
  const targetDatabase=databaseName(targetProject),sourceDatabase=backup.payload.database;
  fail(targetProject.startsWith('demo-'),'Writes are emulator-only');
  if(mode==='copy')fail(sourceDatabase===targetDatabase,'Copy requires source and target in the same demo database; restore a backup first');
  const rows=backup.payload.documents.map(doc=>({doc,mapped:mode==='restore'?{source:doc.path,target:doc.path,cohort:'restore'}:mapDocument(doc.path,{datasetYears})}));
  // All paths are classified before filtering; an unknown descendant cannot be silently skipped.
  const selected=rows.filter(r=>mode==='restore'||!cohort||r.mapped.cohort===cohort);
  fail(selected.length>0,'Empty cohort');assertUniqueTargets(selected.map(r=>r.mapped));
  const moved=new Map(selected.map(r=>[r.doc.path,r.mapped.target]));
  const missing=new Set(backup.payload.missingParents);
  const records=selected.map(({doc,mapped})=>{
    fail(!mapped.target.startsWith('system/migrations/runs/'),'Reserved migration journal path');
    const references=[];
    const fields=transformReferences(doc.fields,ref=>{
      const parsed=parseReference(ref);fail(parsed.database===sourceDatabase,'Cross-database reference requires explicit review');
      // Referenced missing documents are legitimate; path mapping must still be known for copy.
      let destination=parsed.path;
      if(mode==='copy') {
        const mappedRef=mapDocument(parsed.path,{datasetYears});
        if(!cohort||moved.has(parsed.path)||(missing.has(parsed.path)&&(!cohort||mappedRef.cohort===cohort)))destination=mappedRef.target;
      }
      const target=`${targetDatabase}/documents/${destination}`;references.push({before:ref,after:target});return target;
    });
    const transformations=[];
    if(mode==='copy'&&doc.path.startsWith('staffAccounts/')&&doc.path.split('/').length===2&&fields.legacyProfilePath) {
      const source=fields.legacyProfilePath.stringValue;fail(typeof source==='string'&&/^staffProfiles\/[^/]+$/.test(source),'Unexpected legacyProfilePath');
      if(!cohort||moved.has(source)){fields.legacyProfilePath={stringValue:moved.get(source)||mapDocument(source,{datasetYears}).target};transformations.push('legacyProfilePath');}
    }
    return {...mapped,sourceUpdateTime:doc.updateTime,fields,hash:fieldDigest(fields),references,transformations};
  });
  const payload={format:'sgcu-layout-plan-v1',layoutVersion,mode,cohort:cohort||'all',sourceDatabase,targetDatabase,backupChecksum:backup.checksum,roots:backup.payload.roots,records,missingParents:backup.payload.missingParents,readyForProductionWrites:false};
  return {payload,checksum:digest(payload)};
}
export function validatePlan(plan) {
  fail(plan?.payload?.format==='sgcu-layout-plan-v1'&&plan.checksum===digest(plan.payload),'Plan checksum/format mismatch');
  fail(/^projects\/demo-[a-z0-9-]+\/databases\/\(default\)$/.test(plan.payload.targetDatabase)&&plan.payload.readyForProductionWrites===false,'Non-demo plan refused');
  fail(plan.payload.layoutVersion===layoutVersion&&['copy','restore'].includes(plan.payload.mode),'Unsupported plan');
  const sources=new Set();
  for(const r of plan.payload.records){validPath(r.source);validPath(r.target);fail(!sources.has(r.source),'Duplicate source');sources.add(r.source);validateFields(r.fields);fail(r.hash===fieldDigest(r.fields),'Record checksum mismatch');}
  assertUniqueTargets(plan.payload.records);return plan;
}
