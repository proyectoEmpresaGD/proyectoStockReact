import test from 'node:test';
import assert from 'node:assert/strict';
import {buildVisibleOrdersQuery} from '../../server/utils/orderVisibility.js';
import {createFairOcrLimit} from '../../server/middlewares/fairOcrLimit.js';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('portfolio and invoice scope are applied together with parameters',()=>{
 const q=buildVisibleOrdersQuery({codrepres:['R1'],codclien:['C1'],countOnly:true});
 assert.deepEqual(q.params,[['C1'],['R1']]); assert.match(q.text,/c\.codclien = ANY\(\$1\)/); assert.match(q.text,/c\.codrepre = ANY\(\$2\)/); assert.match(q.text,/2026-11-12/); assert.match(q.text,/COUNT\(\*\)/);
});
test('empty portfolio never opens access; admin retains full scope',()=>{
 assert.match(buildVisibleOrdersQuery({codrepres:[]}).text,/WHERE FALSE/);
 assert.equal(buildVisibleOrdersQuery({canViewHInvoices:true}).text,'SELECT DISTINCT p.npedventa FROM pedventa p');
});
test('untrusted codes remain SQL parameters',()=>{const q=buildVisibleOrdersQuery({codrepres:["R'1"]});assert.ok(!q.text.includes("R'1"));assert.deepEqual(q.params,[["R'1"]]);});
const response=()=>({statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},json(v){this.body=v;return this}});
const req=id=>({user:{id}});
test('OCR quotas reset and do not affect other users',async()=>{
 let t=0; const guard=createFairOcrLimit({now:()=>t,limit:2}); let calls=0; const action=()=>++calls;
 await guard(req(1),response(),action);await guard(req(1),response(),action);const denied=response();await guard(req(1),denied,action);assert.equal(denied.statusCode,429);assert.equal(denied.headers['Retry-After'],'60');await guard(req(2),response(),action);t=60000;await guard(req(1),response(),action);assert.equal(calls,4);
});
test('OCR concurrent requests and failures release capacity',async()=>{
 const guard=createFairOcrLimit({maxConcurrent:1});let release;const pending=guard(req(1),response(),()=>new Promise(r=>release=r));const denied=response();await guard(req(2),denied,()=>assert.fail());assert.equal(denied.statusCode,429);release();await pending;await assert.rejects(guard(req(2),response(),()=>{throw Error('test')}));assert.equal(await guard(req(2),response(),()=>42),42);
});
test('OCR requires identity and is only attached to recognition',async()=>{const r=response();await createFairOcrLimit()({},r,()=>assert.fail());assert.equal(r.statusCode,401);const src=read('server/routes/ferias.js');assert.equal((src.match(/limitOcr\(req,res/g)||[]).length,1);assert.match(src,/router.post\('\/tarjeta\/leer'[\s\S]*?limitOcr\(req,res/);});
test('dashboard uses count and endpoints share server permission',()=>{assert.match(read('src/services/homeIndicatorsClient.js'),/api\/pedventa\/count/);assert.match(read('server/routes/pedventa.js'),/router.get\('\/count', canReadOrders/);assert.match(read('server/controllers/pedventa.js'),/getCount\(\{ \.\.\.normalizeUserClientAccess\(req.user\), canViewHInvoices: canViewClientHInvoices\(req.user\)/);assert.doesNotMatch(read('server/controllers/pedventa.js'),/error: error\.message/);});
