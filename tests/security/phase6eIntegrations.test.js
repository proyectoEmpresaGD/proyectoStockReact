import test from 'node:test';
import assert from 'node:assert/strict';
import { createCdiReadOnlyClient } from '../../server/services/cdiReadOnlyClient.js';
import { createCdiTestClient } from '../../server/services/cdiTestClient.js';
import { createSgaCdiLogisticsClient } from '../../server/services/sgaCdiLogisticsClient.js';
import { discardReader, discardResponseBody } from '../../server/services/externalResponseCleanup.js';
import { createFairCardOcr } from '../../server/services/feriasOcr.js';
const env = { CDI_EMPRESA:'BD000001', CDI_API_KEY:'fake', CDI_READ_ENABLED:'true', CDI_TEST_EMPRESA:'BD000002', CDI_TEST_API_KEY:'fake', CDI_TEST_WRITES_ENABLED:'true', CDI_TEST_ENVIRONMENT_CONFIRMED:'SI_ENTORNO_DE_PRUEBAS', CDI_LOGISTICS_TEST_EMPRESA:'BD000002', CDI_LOGISTICS_TEST_API_KEY:'fake', CDI_LOGISTICS_TEST_WRITES_ENABLED:'true', CDI_LOGISTICS_TEST_CONFIRMED:'SI_EMPRESA_DE_ENSAYO' };
const cases = [
 ['read', createCdiReadOnlyClient, c=>c.read('stock',{}), 2*1024*1024, 'CDI_RESPONSE_TOO_LARGE'],
 ['test', createCdiTestClient, c=>c.invoke('CDIGEST.CDI.pedidos.servir',{},'SGA-TEST-00000000-0000-4000-8000-000000000001'),1024*1024,'CDI_TEST_RESPONSE_TOO_LARGE'],
 ['logistics', createSgaCdiLogisticsClient,c=>c.invoke('inventory',{},'SGA-LOG-00000000-0000-4000-8000-000000000001'),2*1024*1024,'SGA_CDI_BAD_RESPONSE']
];
for(const [name,create,invoke,limit,code] of cases) for(const header of [true,false]) test(`${name}: cancels oversized ${header?'declared':'streamed'} body without retry`,async()=>{
 let cancelled=0,calls=0;
 const response=new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array(limit+1));},cancel(){cancelled++;}}),{headers:header?{'content-length':String(limit+1)}:{}});
 const client=create({env,fetchImpl:async()=>{calls++;return response;}});
 await assert.rejects(invoke(client),e=>e.code===code&&(name==='read'||e.uncertain===true));
 assert.equal(cancelled,1);assert.equal(calls,1);assert.equal(response.body.locked,false);
});
test('interrupted write response remains uncertain, never retried',async()=>{
 let calls=0;
 const client=createCdiTestClient({env,fetchImpl:async()=>{calls++;return new Response(new ReadableStream({start(c){c.error(new Error('private upstream detail'));}}));}});
 await assert.rejects(cases[1][2](client),e=>e.code==='CDI_TEST_INCOMPLETE_RESPONSE'&&e.uncertain&&!e.message.includes('private'));
 assert.equal(calls,1);
});
test('cleanup failure never masks original error',async()=>{
 discardReader({cancel(){throw Error('cleanup');}});discardResponseBody({body:{cancel:()=>Promise.reject(Error('cleanup'))}});await Promise.resolve();
});
test('fair OCR discards rate-limited body and preserves 429',async()=>{
 let cancelled=0;const ocr=createFairCardOcr({env:{NVIDIA_API_KEY:'fake'},fetchImpl:async()=>new Response(new ReadableStream({cancel(){cancelled++;}}),{status:429})});
 await assert.rejects(ocr.extract({data:'data:image/jpeg;base64,/9j/AA=='}),e=>e.status===429);assert.equal(cancelled,1);
});

test('FTP controllers close clients even if authentication fails (structural)',async()=>{
 const {readFile}=await import('node:fs/promises');
 for(const name of ['auth','notas']){
  const source=await readFile(new URL(`../../server/controllers/${name}.js`,import.meta.url),'utf8');
  assert.match(source,/async function withFtp\(fn\) \{[\s\S]*?try \{\s*await client\.access\([\s\S]*?return await fn\(client\);\s*\} finally \{\s*client\.close\(\);/);
 }
});
