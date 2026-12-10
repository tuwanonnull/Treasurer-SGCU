// Project runtime currently supports year 2568. This does not infer a year from dataset IDs.
const scoped = Symbol('project-layout');
const markerPath = 'system/migrations/layout/projects';
const unavailable = () => Object.assign(new Error('โครงสร้างข้อมูลโครงการเปลี่ยนหรือกำลังหยุดเขียน กรุณาโหลดใหม่'), {status:503});
export async function projectDatabase(db) {
  if (db[scoped]) return db;
  const marker = db.doc(markerPath);
  const readLayout = snap => {
    const data = snap.exists ? snap.data() : {activeLayout:'legacy',writesPaused:false};
    if (!['legacy','grouped-v1'].includes(data.activeLayout) || data.writesPaused !== false) throw unavailable();
    return data.activeLayout;
  };
  const layout = readLayout(await marker.get());
  const map = path => {
    if (layout === 'legacy') return path;
    return path.replace(/^projectLiveConfig\/2568$/, 'projects/2568/settings/runtime')
      .replace(/^projectBackupStatus\/2568$/, 'projects/2568/backupStatus/latest')
      .replace(/^projectAccess\/2568\/members(?=\/|$)/, 'projects/2568/members')
      .replace(/^projectAccess\/2568$/, 'projects/2568/settings/legacyAccess')
      .replace(/^(projectDatasets|projectRecordDatasets)(?=\/|$)/, 'projects/2568/datasets')
      .replace(/^(projects\/2568\/datasets\/[^/]+\/projects\/[^/]+)\/requests(?=\/|$)/, '$1/changeRequests');
  };
  const guard = async tx => {if (readLayout(await tx.get(marker)) !== layout) throw unavailable();};
  const unwrapped = new WeakMap();
  const raw = value => unwrapped.get(value) || value;
  const transaction = (callback, options) => db.runTransaction(async tx => {
    await guard(tx);
    const wrapped = new Proxy(tx, {get(target,key){
      if (['get','getAll','create','set','update','delete'].includes(key)) return (...args) => target[key](...args.map(raw));
      const value=target[key];return typeof value==='function'?value.bind(target):value;
    }});
    return callback(wrapped);
  }, options);
  const document = logical => {
    const ref=db.doc(map(logical));
    const wrapped=new Proxy(ref,{get(target,key){
      if(key==='collection')return name=>collection(logical+'/'+name);
      if(['create','set','update','delete'].includes(key))return (...args)=>transaction(tx=>{tx[key](ref,...args);});
      const value=target[key];return typeof value==='function'?value.bind(target):value;
    }});unwrapped.set(wrapped,ref);return wrapped;
  };
  const collection = logical => {
    // These roots are virtual collections after grouping; callers must specify the supported year.
    if(layout==='grouped-v1'&&['projectLiveConfig','projectAccess','projectBackupStatus'].includes(logical))return {doc(year){
      if(year!=='2568')throw new Error('Unsupported project academic year');return document(logical+'/'+year);
    }};
    const ref=db.collection(map(logical));
    const wrapped=new Proxy(ref,{get(target,key){
      if(key==='doc')return id=>document(logical+'/'+(id??target.doc().id));
      if(key==='add')return async data=>{const doc=document(logical+'/'+target.doc().id);await doc.create(data);return doc;};
      const value=target[key];return typeof value==='function'?value.bind(target):value;
    }});unwrapped.set(wrapped,ref);return wrapped;
  };
  return new Proxy(db,{get(target,key){
    if(key===scoped)return true;
    if(key==='collection')return collection;
    if(key==='doc')return document;
    if(key==='runTransaction')return transaction;
    if(key==='batch')return ()=>{
      const writes=[];const batch={commit:()=>transaction(tx=>{for(const [kind,args]of writes)tx[kind](...args);})};
      for(const kind of ['create','set','update','delete'])batch[kind]=(...args)=>{writes.push([kind,args]);return batch;};
      return batch;
    };
    const value=target[key];return typeof value==='function'?value.bind(target):value;
  }});
}
