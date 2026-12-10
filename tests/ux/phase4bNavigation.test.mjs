import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeMenuText, searchMenuSections } from '../../src/features/navigation/menuSearch.js';
const tree = [
  {label:'Clientes',links:[{label:'Agenda comercial',to:'/agenda'},{label:'Ferias',to:'/ferias'}]},
  {label:'Documentos',links:[{label:'Facturas',subheader:true,sublinks:[]},{label:'Etiquetas Q&M',subheader:true,sublinks:[{label:'Etiqueta sin QR',to:'/qr'},{label:'Etiqueta Personalizable',to:'/custom'}]}]},
  {label:'Informes',links:[]},
];
const translate = (s) => ({Clientes:'Customers','Agenda comercial':'Sales calendar',Documentos:'Documents'}[s] || s);
const targets = (result) => result.flatMap(s=>s.links.flatMap(l=>l.subheader?l.sublinks.map(c=>c.to):[l.to]));
test('normaliza tildes, mayúsculas y espacios',()=>assert.equal(normalizeMenuText('  GESTIÓN   Técnica '),'gestion tecnica'));
test('buscar categoría muestra sus enlaces autorizados',()=>assert.deepEqual(targets(searchMenuSections(tree,'clientes')),['/agenda','/ferias']));
test('buscar subgrupo muestra únicamente sus hijos',()=>assert.deepEqual(targets(searchMenuSections(tree,'etiquetas q&m')),['/qr','/custom']));
test('busca en categoría y nombre con varias palabras',()=>assert.deepEqual(targets(searchMenuSections(tree,'documentos sin qr')),['/qr']));
test('busca traducciones de categoría y enlace',()=>assert.deepEqual(targets(searchMenuSections(tree,'customers sales',translate)),['/agenda']));
test('no devuelve grupos sin enlaces autorizados',()=>{assert.deepEqual(searchMenuSections(tree,'facturas'),[]);assert.deepEqual(searchMenuSections(tree,'informes'),[]);});
test('consulta vacía conserva todos los destinos autorizados sin grupos vacíos',()=>assert.deepEqual(targets(searchMenuSections(tree,'  ')),['/agenda','/ferias','/qr','/custom']));
test('no modifica la estructura autorizada original',()=>{const before=JSON.stringify(tree);searchMenuSections(tree,'qr');assert.equal(JSON.stringify(tree),before);});
test('el componente filtra permisos antes de buscar y usa un solo resultado para estado vacío',()=>{const s=readFileSync(new URL('../../src/components/navbar.jsx',import.meta.url),'utf8');assert.match(s,/const accessibleSections = user\?\.role/);assert.match(s,/searchMenuSections\(accessibleSections, searchTerm, t\)/);assert.match(s,/visibleSections\.map/);assert.match(s,/searching && visibleSections\.length === 0/);assert.match(s,/filterLinksByRole\(Array\.isArray\(group\.sublinks\)/);});
