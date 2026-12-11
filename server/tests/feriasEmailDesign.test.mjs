import test from 'node:test';
import assert from 'node:assert/strict';
import {mailHtml} from '../services/feriasRules.js';
import {FAIR_CLIENT_FIELDS} from '../../shared/feriasClientFields.js';
const record={id:'ref-123',fair:'Paris Déco Off',type:'PEDIDO',salesperson:'Comercial',registrarUsername:'user01',representativeName:'Representante',representativeCode:'004',client:{company:'Maison Test',contact:'Ana',code:'001',notes:'Nota privada'},lines:[{code:'ARE01',description:'Tejido & lino',quantity:15,unit:'m',agreedPrice:0,currency:'EUR'},{code:'ARE02',description:'Otro tejido',quantity:2,unit:'ud',agreedPrice:null}],observations:'Entregar\npor la tarde',requestedDelivery:'Marzo',deliveryAddress:'Dirección especial'};
test('correo interno conserva todos los campos y precios, con artículos antes de ficha ampliada',()=>{
 const client={...record.client,...Object.fromEntries(FAIR_CLIENT_FIELDS.map(([key])=>[key,`VAL_${key}`]))};
 const html=mailHtml({...record,client});
 for(const [key] of FAIR_CLIENT_FIELDS) assert.ok(html.includes(`VAL_${key}`),key);
 for(const value of ['ref-123','user01','Representante','Nota privada','Marzo','Dirección especial','Entregar\npor la tarde','ARE01','15 m','0 EUR','2 ud','Sin precio pactado','Tejido &amp; lino']) assert.ok(html.includes(value),value);
 assert.ok(html.indexOf('Artículos solicitados')<html.indexOf('Datos de empresa y contacto'));
 assert.match(html,/no genera ni reserva pedidos automáticamente/);
});
test('contacto no muestra tabla de artículos',()=>{const html=mailHtml({...record,type:'CONTACTO',lines:[]});assert.match(html,/Registro de contacto/);assert.doesNotMatch(html,/Artículos solicitados/);});
test('agradecimientos localizados, sin datos internos ni promesa de pedido',()=>{
 for(const [language,cta] of [['es','Descubrir nuestras colecciones'],['en','Explore our collections'],['fr','Découvrir nos collections']]){
  const html=mailHtml({...record,language},false);
  assert.ok(html.includes(`lang="${language}"`));assert.ok(html.includes(cta));assert.ok(html.includes('Paris Déco Off'));assert.ok(html.includes("logoCJM_group.png"));
  for(const secret of ['ref-123','user01','Nota privada','Dirección especial','ARE01','15 m']) assert.ok(!html.includes(secret));
 }
});
test('escapa contenido dinámico en las dos plantillas',()=>{
 const attack='<script>alert(1)</script>';const data={...record,fair:attack,client:{company:attack,contact:attack},observations:attack,lines:[{code:attack,description:attack,quantity:1,unit:'m'}]};
 for(const internal of [true,false]){const html=mailHtml(data,internal);assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;/);}
});
test('saludo sin contacto y fallback de idioma',()=>{const html=mailHtml({...record,language:'xx',client:{}},false);assert.match(html,/lang="es"/);assert.match(html,/Hola,/);});

test('todos los correos incluyen logotipo corporativo y cuatro enlaces directos',()=>{
 for(const internal of [true,false]) for(const language of ['es','en','fr']) {
 const html=mailHtml({...record,language},internal);
 assert.match(html,/logoCJM_group\.png/);
 for(const name of ['arena','bassari','flamenco','harbour']) assert.ok(html.includes(`href="https://www.cjmw.eu/#/${name}Home"`),name);
 assert.doesNotMatch(html,/src="cid:/);
 }
});
