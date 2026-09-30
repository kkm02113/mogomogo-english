import assert from 'node:assert/strict';
import { createSampleExam } from '../lib/sample.ts';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5173';
async function session(){const r=await fetch(base+'/api/session');assert.equal(r.status,200);return r.headers.get('set-cookie')!.split(';')[0];}
const a=await session(),b=await session();const exam=createSampleExam();
const call=async(path:string,cookie:string,method='GET',body?:unknown,origin=base)=>{for(let attempt=0;;attempt++){const response=await fetch(base+path,{method,headers:{cookie,origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});if(attempt<2&&response.status===503&&(await response.clone().text()).includes('Your worker restarted mid-request'))continue;return response;}};
assert.equal((await call('/api/exams',a,'POST',{exam})).status,200);
const mine=await (await call('/api/exams',a)).json() as {exams:{id:string}[]};assert(mine.exams.some(e=>e.id===exam.id));
const other=await (await call('/api/exams',b)).json() as {exams:{id:string}[]};assert(!other.exams.some(e=>e.id===exam.id));
assert.equal((await call('/api/exams?id='+exam.id,b,'DELETE')).status,404);
assert.equal((await call('/api/exams',a,'POST',{exam},'https://unrelated.example')).status,403);
assert.equal((await call('/api/exams',a,'POST',{exam:{...exam,title:''}})).status,400);
const notReady=await call('/api/generate',a,'POST',{});assert.equal(notReady.status,503);
assert.equal((await call('/api/exams?id='+exam.id,a,'DELETE')).status,200);
assert.equal((await fetch(base+'/api/exams')).status,401);
console.log('PASS: save, reload, owner isolation, delete isolation, origin check, validation, missing-key state, cleanup, missing session');
