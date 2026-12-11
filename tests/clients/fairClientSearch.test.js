import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildOrderHInvoiceExclusionSql} from '../../server/utils/clientInvoiceSeriesAccess.js';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
function makeModel(){
 const calls=[];
 const pool={query:async(sql,params)=>{calls.push({sql,params});return {rows:[{codclien:'00123',razclien:'Maison'}]};}};
 const src=read('server/models/Postgres/clients.js');
 const code=src.slice(src.indexOf('const buildNormalizedClientSearch =')).replace('export class ClienteModel','class ClienteModel');
 return {calls, Model:new Function('pool','CLIENT_FIELDS','buildOrderHInvoiceExclusionSql',code+'\nreturn ClienteModel;')(pool,[],buildOrderHInvoiceExclusionSql)};
}
test('Ferias comparte normalización de Clientes y parámetros seguros para código con puntuación',async()=>{
 const {calls,Model}=makeModel();
 await Model.search({query:'00-123',codrepres:['REP01']});
 const rows=await Model.searchForFair({query:'00-123',codrepres:['REP01'],codclien:['00123']});
 assert.equal(rows[0].codclien,'00123');
 assert.equal(calls[0].params[0],'%00123%');
 assert.deepEqual(calls[1].params,[['00123'],['REP01'],['00123'],'00123',12]);
 assert.match(calls[1].sql,/c\.codclien = ANY\(\$1\)/);
 assert.match(calls[1].sql,/c\.codrepre = ANY\(\$2\)/);
 assert.match(calls[1].sql,/THEN 0[\s\S]*THEN 1/);
 assert.doesNotMatch(calls[1].sql,/pedventa|visitas/);
});
test('búsqueda combinada normaliza acentos y conserva campos adicionales',async()=>{
 const {calls,Model}=makeModel();
 await Model.searchForFair({query:'Máisón París',limit:99});
 assert.deepEqual(calls[0].params,[['maison','paris'],'maisonparis',20]);
 assert.match(calls[0].sql,/c\.nif, c\.email, c\.tlfno, c\.localidad/);
 assert.match(calls[0].sql,/unnest\(\$1::text\[\]\)/);
});
test('carteras vacías y texto sin caracteres válidos no acceden a la BD',async()=>{
 const {calls,Model}=makeModel();
 for(const args of [{query:'Maison',codrepres:[]},{query:'Maison',codclien:[]},{query:'--'}]) assert.deepEqual(await Model.searchForFair(args),[]);
 assert.equal(calls.length,0);
});
test('Ferias reutiliza el componente de Clientes sin descartar resultados por NIF o localidad y conserva la ficha',()=>{
 const page=read('src/pages/FeriasPage.jsx'),bar=read('src/components/clientes/SearchBarClients.jsx');
 assert.match(page,/import SearchBarClients from/);
 assert.match(page,/fairClient:item,codclien:item.code,razclien:item.company/);
 assert.match(page,/handleSuggestionClick=\{option=>chooseExisting\(option.fairClient\)\}/);
 assert.match(page,/setClient\(\{\.\.\.blankClient\(\),\.\.\.item\}\)/);
 assert.match(page,/selectFirstOnEnter trustServerMatches/);
 assert.match(bar,/trustServerMatches = false/);
 assert.match(bar,/trustServerMatches \? data : data.filter/);
 assert.match(bar,/suggestionAbortRef.current\?\.abort\(\)/);
});
