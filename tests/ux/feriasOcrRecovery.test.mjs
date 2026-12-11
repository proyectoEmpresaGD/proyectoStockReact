import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reconcileCardReading} from '../../src/features/ferias/cardFields.js';
import {resizeImage} from '../../src/features/ferias/cardImages.js';
const page=readFileSync(new URL('../../src/pages/FeriasPage.jsx',import.meta.url),'utf8');
test('segunda lectura corrige datos automáticos sin alterar los escritos por el usuario',()=>{
 const first=reconcileCardReading({company:'Manual',email:'',phone:'',city:''},{company:'Otro',email:'wrong@example.com',phone:'00123',city:'Paris'});
 assert.equal(first.client.company,'Manual');assert.equal(first.client.email,'wrong@example.com');
 const second=reconcileCardReading({...first.client,phone:'Manual phone'}, {company:'Otro',email:'correct@example.com',phone:'222',city:''}, first.auto);
 assert.equal(second.client.company,'Manual');assert.equal(second.client.phone,'Manual phone');assert.equal(second.client.email,'correct@example.com');assert.equal(second.client.city,'');assert.equal(second.auto.phone,undefined);
});
test('campos desconocidos no se incorporan y los datos originales no mutan',()=>{
 const client={company:'',contact:'Ana'};const r=reconcileCardReading(client,{company:'CJM',contact:'Otro',role:'admin',constructor:'bad'});
 assert.deepEqual(client,{company:'',contact:'Ana'});assert.equal(r.client.company,'CJM');assert.equal(r.client.contact,'Ana');assert.equal(r.client.role,undefined);assert.equal(Object.hasOwn(r.client,'constructor'),false);
});
test('lectura explícita sin casilla, ambas caras, control de concurrencia y confirmación de registro aparte',()=>{
 assert.doesNotMatch(page,/checked=\{allowExternalOcr\}/);
 assert.match(page,/aria-describedby="fair-ocr-notice" onClick=\{readCard\}/);
 assert.match(page,/allowExternalOcr:true/);assert.match(page,/cardPhotos\.filter\(Boolean\)/);
 assert.match(page,/cardBusy\.current=true/);assert.match(page,/cardVersion\.current/);
 assert.match(page,/checked=\{privacy\}/);assert.match(page,/Elegir imagen/);
});
test('preparación de foto conserva hasta 1800 px y no supera presupuesto de dos imágenes',async()=>{
 const oldImage=globalThis.Image,oldDoc=globalThis.document,oldCreate=URL.createObjectURL,oldRevoke=URL.revokeObjectURL;
 let size,quality,revoked=false;
 try {
  URL.createObjectURL=()=> 'blob:test';URL.revokeObjectURL=()=>{revoked=true;};
  globalThis.Image=class {width=3600;height=2400;set src(v){queueMicrotask(()=>this.onload());}};
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}}),toDataURL(type,q){size=[this.width,this.height];quality=q;return 'data:image/jpeg;base64,'+'A'.repeat(1000);}})};
  const r=await resizeImage({type:'image/jpeg'});assert.deepEqual(size,[1800,1200]);assert.equal(quality,0.88);assert.ok(r.data.length*2<1900000);assert.ok(revoked);
 } finally {globalThis.Image=oldImage;globalThis.document=oldDoc;URL.createObjectURL=oldCreate;URL.revokeObjectURL=oldRevoke;}
});
