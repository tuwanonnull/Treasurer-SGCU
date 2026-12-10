// Use only documented REST operations: read source/control versions inside a
// read-write transaction, then atomically create destinations and receipts.
export async function transactionalCopyCommit(post,operations) {
 const reads=operations.filter(w=>w.verify),writes=operations.filter(w=>!w.verify);
 if(!reads.length||!writes.length||reads.some(w=>typeof w.verify!=='string'||!w.currentDocument?.updateTime)||writes.some(w=>!w.update||w.currentDocument?.exists!==false||w.delete||w.transform))throw Error('Invalid create-only transaction');
 let transaction;
 try {
  ({transaction}=await post('beginTransaction',{options:{readWrite:{}}}));
  if(typeof transaction!=='string'||!transaction)throw Error('Missing transaction');
  const rows=await post('batchGet',{transaction,documents:reads.map(w=>w.verify),mask:{fieldPaths:['migrationReadProjectionUnused']}});
  if(!Array.isArray(rows))throw Error('Invalid transactional read');
  const found=new Map(rows.filter(r=>r.found).map(r=>[r.found.name,r.found]));
  for(const read of reads)if(found.get(read.verify)?.updateTime!==read.currentDocument.updateTime)throw Error('Source or control changed before commit');
  return await post('commit',{transaction,writes});
 }catch(error){
  if(transaction)try{await post('rollback',{transaction});}catch{}
  throw error;
 }
}
