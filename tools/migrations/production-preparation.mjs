// Offline preparation only: no credentials, SDK, network or production writer.
import {mappings, mapDocument, assertUniqueTargets} from './database-layout.mjs';
import {validateBackup, buildPlan, sealBackup, digest} from './typed-backup.mjs';

export function prepareIndexes(config) {
  if (!Array.isArray(config.indexes) || (config.fieldOverrides || []).length) throw Error('Review index config/field overrides explicitly');
  const indexes = new Map();
  const add = index => indexes.set(digest(index), structuredClone(index));
  for (const index of config.indexes) {
    if (!['COLLECTION', 'COLLECTION_GROUP'].includes(index.queryScope)) throw Error('Unknown index scope');
    const targets = [...new Set(mappings.filter(m => m.source.split('/').at(-2) === index.collectionGroup).map(m => m.target.split('/').at(-2)))];
    if (!targets.length || targets.some(t => t.includes('{'))) throw Error('Unmapped index collection');
    add(index); // Keep old indexes through the rollback window.
    for (const collectionGroup of targets) add({...index, collectionGroup});
  }
  return {indexes: [...indexes.values()], fieldOverrides: []};
}

export function inspectSource(backup, inventory) {
  validateBackup(backup);
  if (backup.payload.database !== 'projects/departmentwebsite-5aec1/databases/(default)' || inventory.project !== 'departmentwebsite-5aec1' || inventory.completeForScope !== true) throw Error('Complete production read evidence required');
  const roots = inventory.collections.filter(c => !c.path.includes('/')).map(c => c.path).sort();
  if (JSON.stringify(roots) !== JSON.stringify([...backup.payload.roots].sort())) throw Error('Root set changed; review another inventory/export');
  const knownRoots = new Set(mappings.map(m => m.source.split('/')[0]));
  if (roots.some(root => !knownRoots.has(root))) throw Error('Unmapped source root');
  const documents = backup.payload.documents;
  const byPath = new Map(documents.map(d => [d.path, d]));
  const datasetYears = {};
  for (const doc of documents.filter(d => /^projectLiveConfig\/[^/]+$/.test(d.path))) {
    const year = doc.path.split('/')[1];
    const id = doc.fields.datasetId?.stringValue;
    const version = doc.fields.recordSchemaVersion;
    const schema = version ? (version.integerValue ?? version.doubleValue) : 1;
    if (!/^25\d{2}$/.test(year) || !id || ![1, 2, '1', '2'].includes(schema)) throw Error('Unverified project selector');
    const root = Number(schema) === 2 ? 'projectRecordDatasets' : 'projectDatasets';
    const key = `${root}/${id}`;
    if (!byPath.has(key) || (datasetYears[key] && datasetYears[key] !== year)) throw Error('Missing or conflicting dataset binding');
    datasetYears[key] = year;
  }
  const entries = documents.map(doc => mapDocument(doc.path, {datasetYears}));
  assertUniqueTargets(entries);
  // Restore rebases typed references into an isolated demo namespace. Planning the
  // next copy then validates all field transformations without touching Firestore.
  const project = 'demo-production-preparation';
  const restore = buildPlan(backup, {targetProject: project, mode: 'restore'});
  const rebased = sealBackup({project, roots: backup.payload.roots,
    documents: restore.payload.records.map(r => ({path: r.target, fields: r.fields, createTime: byPath.get(r.source).createTime, updateTime: r.sourceUpdateTime})),
    missingParents: backup.payload.missingParents, startedAt: backup.payload.startedAt, finishedAt: backup.payload.finishedAt});
  const copy = buildPlan(rebased, {targetProject: project, datasetYears});
  const cohorts = {};
  for (const entry of entries) cohorts[entry.cohort] = (cohorts[entry.cohort] || 0) + 1;
  const referenceCount = copy.payload.records.reduce((n, r) => n + r.references.length, 0);
  const stringPathTransforms = copy.payload.records.reduce((n, r) => n + r.transformations.length, 0);
  const countDrift = roots.filter(root => documents.filter(d => d.path.split('/')[0] === root && d.path.split('/').length === 2).length !== inventory.collections.find(c => c.path === root).count).length;
  return {backupChecksum: backup.checksum, documents: documents.length, rootCollections: roots.length,
    missingParents: backup.payload.missingParents.length, cohorts, datasetYears, referenceCount, stringPathTransforms,
    rootCountsChangedDuringRead: countDrift, consistentSnapshot: false, contentMappingValidated: true,
    productionWrites: 0, readyForProductionWrites: false,
    limitations: ['Live sequential read; repeat after freeze/drain', 'Firestore only; Auth, Storage objects and external files are not backed up', 'Local copy only; off-device backup and real-data restore must be verified', 'Release, indexes, writer inventory and production execution tooling still require acceptance']};
}
