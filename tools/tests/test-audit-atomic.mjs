import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../../web/js/core/app.audit-log.js',import.meta.url),'utf8');
let seq=0,revision=0,denyLog=false,loseResponse=false;
const db=new Map(),errors=[];
const ref=path=>({path,id:path.split('/').at(-1)});
const snapshot=ref=>({exists:()=>db.has(ref.path),data:()=>structuredClone(db.get(ref.path))});
const fs={db:{},collection:(_db,name)=>({path:name}),doc:(first,second,id)=>ref(id?`${second}/${id}`:`${first.path}/${second||'event-'+(++seq)}`),serverTimestamp:()=>({seconds:100,nanoseconds:seq}),
 async runTransaction(_db,fn){for(let n=0;n<10;n++){const rev=revision,writes=[];const result=await fn({get:async r=>snapshot(r),set:(r,d,o)=>writes.push([r.path,o?.merge?{...db.get(r.path),...d}:d]),delete:r=>writes.push([r.path,undefined])});if(rev!==revision)continue;if(denyLog&&writes.some(([p])=>p.startsWith('auditLogs/')))throw Object.assign(Error('denied'),{code:'permission-denied'});for(const[p,d]of writes){if(d===undefined)db.delete(p);else db.set(p,structuredClone(d));}revision++;if(loseResponse){loseResponse=false;throw Object.assign(Error('connection lost after commit'),{code:'unavailable'});}return result;}throw Error('retry exhausted');}};
const ctx=vm.createContext({window:{sgcuFirestore:fs,sgcuAuth:{auth:{currentUser:{uid:'staff',email:'staff@chula.ac.th',displayName:'Staff'}}},dispatchEvent:e=>errors.push(e)},document:{getElementById:()=>null},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},console:{error(){}},structuredClone});
vm.runInContext(source,ctx);const api=ctx.window.sgcuAuditLog;
const booking=ref('meetingRoomBookings/request');const original={status:'pending',updatedAt:{seconds:1,nanoseconds:0},roomId:'r',date:'2027-01-15',startTime:'08:00',endTime:'16:00',phone:'secret',requesterSnapshot:{phone:'secret'}};
const options={ref:booking,expected:original.updatedAt,data:{status:'approved'},action:'booking.status_updated_by_staff',entityType:'meetingRoomBooking',source:'web_app_staff'};
db.set(booking.path,structuredClone(original));denyLog=true;
await assert.rejects(api.mutate(options),/denied/);assert.deepEqual(db.get(booking.path),original);assert.equal(db.size,1);assert.equal(errors.length,1);
denyLog=false;
const results=await Promise.allSettled([api.mutate(options),api.mutate(options)]);
// Concurrent identical requests share an operation ID; both may report the same commit.
assert.ok(results.some(r=>r.status==='fulfilled'));assert.equal([...db.keys()].filter(k=>k.startsWith('auditLogs/')).length,1);
const approved=db.get(booking.path);assert.equal(approved.approvedBy,'staff');assert.equal(approved.approvalMethod,'staff');
const event=db.get('auditLogs/'+approved.lastAuditEventId);assert.equal(event.before.status,'pending');assert.equal(event.after.status,'approved');assert.equal(event.actorUid,'staff');assert.ok(!JSON.stringify(event).includes('secret'));
await assert.rejects(api.mutate({...options,data:{status:'rejected'}}),/รายการเปลี่ยนแล้ว/);
const next={...options,expected:approved.updatedAt,data:{status:'rejected',rejectionReason:'Unavailable'}};loseResponse=true;
await assert.rejects(api.mutate(next),/connection lost/);const count=db.size;await api.mutate(next);assert.equal(db.size,count,'retry after lost response must not create another event');
const deletion={ref:booking,remove:true,expected:db.get(booking.path).updatedAt,action:'booking.deleted_by_staff',entityType:'meetingRoomBooking',source:'web_app_staff'};loseResponse=true;
await assert.rejects(api.mutate(deletion),/connection lost/);await api.mutate(deletion);assert.ok(!db.has(booking.path));assert.equal(db.get('auditLogs/delete-meetingRoomBooking-request').before.status,'rejected');
console.log('Atomic audit client: rollback, concurrent requests, stale versions, approval identity, redaction, response-loss retry and delete retry passed.');
const news=[ref('newsItems/one'),ref('newsItems/two')];for(const r of news)db.set(r.path,{title:'Old',status:'draft',contactPhone:'private'});
const edits=news.map(r=>({ref:r,data:{title:'New',status:'published'},action:'content.news.update',entityType:'newsItem',source:'web_app_staff'}));
denyLog=true;await assert.rejects(api.mutateMany(edits),/denied/);for(const r of news)assert.equal(db.get(r.path).title,'Old');
denyLog=false;await api.mutateMany(edits);for(const r of news){const d=db.get(r.path);assert.equal(d.title,'New');const event=db.get('auditLogs/'+d.lastAuditEventId);assert.equal(event.before.title,'Old');assert.equal(event.after.title,'New');assert.ok(!JSON.stringify(event).includes('private'));}
console.log('Bulk audit: failed event rolls back the entire chunk; successful edits retain one minimal before/after event per record.');
const grant=ref('authEmailAccess/reusable@example.com');
for(let n=0;n<2;n++){db.set(grant.path,{active:true});await api.mutate({ref:grant,remove:true,action:'staff.auth_access.delete',entityType:'authEmailAccess',source:'web_app_staff'});}
assert.equal([...db.values()].filter(d=>d.action==='staff.auth_access.delete').length,2,'recreated temporary grants must have independent deletion history');
