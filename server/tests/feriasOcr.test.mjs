import test from 'node:test';
import assert from 'node:assert/strict';
import {createFairCardOcr} from '../services/feriasOcr.js';
const image={name:'tarjeta.jpg',data:'data:image/jpeg;base64,'+Buffer.from([255,216,255,0,1]).toString('base64')};
test('extracción OCR correcta solo completa campos reconocidos',async()=>{
 const ocr=createFairCardOcr({env:{NVIDIA_API_KEY:'simulada'},fetchImpl:async()=>({ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify({company:'Textiles',contact:'Ana'})}}]})})});
 const r=await ocr.extract(image);
 assert.equal(r.company,'Textiles');assert.equal(r.contact,'Ana');assert.equal(r.email,'');
});
test('sin configuración responde con mensaje manual, nunca envía imagen',async()=>{
 const ocr=createFairCardOcr({env:{},fetchImpl:async()=>{throw Error('no debe llamarse');}});
 await assert.rejects(ocr.extract(image),e=>e.status===503&&e.code==='FERIAS_OCR_NO_CONFIGURADO');
});
test('distingue timeout y limitación sin revelar secretos',async()=>{
 const env={NVIDIA_API_KEY:'secreto'};
 const timeout=createFairCardOcr({env,fetchImpl:async()=>{throw Object.assign(new Error('timeout'),{name:'TimeoutError'});}});
 await assert.rejects(timeout.extract(image),e=>e.status===504&&e.code==='FERIAS_OCR_TIMEOUT'&&!e.message.includes('secreto'));
 const limited=createFairCardOcr({env,fetchImpl:async()=>({status:429,ok:false})});
 await assert.rejects(limited.extract(image),e=>e.status===429&&e.code==='FERIAS_OCR_LIMITADO');
});

test('dos caras en una única petición conservan los datos complementarios',async()=>{
 let calls=0;
 const back={...image,data:'data:image/jpeg;base64,'+Buffer.from([255,216,255,1,2]).toString('base64')};
 const ocr=createFairCardOcr({env:{NVIDIA_API_KEY:'simulada'},fetchImpl:async(_url,options)=>{
  calls++;const payload=JSON.parse(options.body);const photos=payload.messages[1].content.filter(part=>part.type==='image_url');
  assert.deepEqual(photos.map(part=>part.image_url.url),[image.data,back.data]);
  return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify({company:'Textiles',email:'ana@example.com'})}}]})};
 }});
 const result=await ocr.extract([image,back]);assert.equal(calls,1);assert.equal(result.company,'Textiles');assert.equal(result.email,'ana@example.com');
});
test('rechaza cero caras, tres caras y una segunda imagen inválida sin llamar al proveedor',async()=>{
 let calls=0;const ocr=createFairCardOcr({env:{NVIDIA_API_KEY:'simulada'},fetchImpl:async()=>{calls++;}});
 for(const input of [[],[image,image,image],[image,{data:'invalid'}]]) await assert.rejects(ocr.extract(input),e=>e.status===400);
 assert.equal(calls,0);
});
