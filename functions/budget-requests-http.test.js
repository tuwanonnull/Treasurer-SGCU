import assert from 'node:assert/strict';
import test from 'node:test';
import {createBudgetRequestHandler} from './budget-requests-http.js';

async function request(overrides={},runtime=()=>{throw Error('private runtime detail');}) {
 const result={status:200,headers:{}};
 const res={set:(key,value)=>{result.headers[key]=value;return res;},status:code=>{result.status=code;return res;},send:body=>{result.body=body;},json:body=>{result.body=body;}};
 await createBudgetRequestHandler(runtime)({method:'POST',is:type=>type==='application/json',get:key=>key==='origin'?'https://example.test':undefined,body:{},...overrides},res);
 return result;
}
test('preflight returns CORS contract without initializing runtime',async()=>{
 const r=await request({method:'OPTIONS'});assert.equal(r.status,204);assert.equal(r.body,'');
 assert.equal(r.headers['Access-Control-Allow-Origin'],'https://example.test');
 assert.equal(r.headers['Access-Control-Allow-Headers'],'Authorization, Content-Type, X-SGCU-Layout-Epoch');
 assert.equal(r.headers['Access-Control-Allow-Methods'],'POST, OPTIONS');
 assert.equal(r.headers.Vary,'Origin');assert.equal(r.headers['Cache-Control'],'no-store');
});
test('rejects wrong method, content type and oversized body before runtime',async()=>{
 assert.equal((await request({method:'GET'})).status,405);
 assert.equal((await request({is:()=>false})).status,400);
 assert.equal((await request({rawBody:Buffer.alloc(512001)})).status,400);
});
test('sanitizes internal failures and preserves authentication errors',async()=>{
 const r=await request();assert.equal(r.status,500);assert.equal(r.body.error,'บันทึกคำของบประมาณไม่สำเร็จ');
 assert.equal((await request({},()=>({}))).status,401);
 assert.equal((await request({get:()=> 'Bearer invalid'},()=>({auth:{verifyIdToken:async()=>{throw Error('secret');}}}))).status,401);
});
