import {mutateBudgetRequest} from './budget-requests.js';

// Keep the HTTP contract testable with the same handler used by Cloud Functions.
export function createBudgetRequestHandler(runtime) {
  return async (req,res)=>{
    res.set('Access-Control-Allow-Origin',req.get('origin')||'*');
    res.set('Vary','Origin');
    res.set('Access-Control-Allow-Headers','Authorization, Content-Type, X-SGCU-Layout-Epoch');
    res.set('Access-Control-Allow-Methods','POST, OPTIONS');
    res.set('Cache-Control','no-store');
    if(req.method==='OPTIONS')return res.status(204).send('');
    if(req.method!=='POST')return res.status(405).json({error:'รองรับ POST เท่านั้น'});
    if(!req.is('application/json')||(req.rawBody?.length||0)>512000)return res.status(400).json({error:'คำขอไม่ถูกต้องหรือใหญ่เกินไป'});
    try{res.json(await mutateBudgetRequest(req.get('authorization'),req.body,await runtime()));}
    catch(error){res.status(error.status||500).json({error:error.status?error.message:'บันทึกคำของบประมาณไม่สำเร็จ'});}
  };
}
