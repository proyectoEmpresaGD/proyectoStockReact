import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectionNames, matchCollection, collectionLabels } from '../../src/hooks/productLabelCollections.mjs';
const item = (n, extras={}) => ({codprodu:'ARE'+n, desprodu:'Color '+n, coleccion:'NANTES',codtipo:'101',...extras});
test('Nombres únicos, acentos, coincidencia completa y sin mezclas',()=>{
    const names=collectionNames(['NANTES','NANTES II','NANTES',null,'','ÁMBAR']);
    assert.equal(names.length,3);
    assert.equal(matchCollection(names,' ambar '),'ÁMBAR');
    assert.equal(matchCollection(names,'nant'),null);
    assert.equal(matchCollection(names,'nantes'),'NANTES');
});
test('125 etiquetas ordenadas, sin repetir referencias ni incluir muestras',()=>{
    const rows=Array.from({length:125},(_,i)=>item(125-i));
    const result=collectionLabels([...rows,item(4),item(126,{codtipo:'107',desprodu:'CUTTING NANTES'}),item(127,{desprodu:'Quality'}),
      item(128,{desprodu:'Cutting'}),item(129,{coleccion:'NANTES II'}),null],'NANTES');
    assert.equal(result.length,125);
    assert.equal(result[1].codprodu,'ARE2');
    assert.equal(result.at(-1).codprodu,'ARE125');
});
test('Colección vacía',()=>assert.deepEqual(collectionLabels([],'NANTES'),[]));
test('Una respuesta tardía no repone etiquetas después de cambiar la búsqueda',async()=>{
    const source=readFileSync(new URL('../../src/hooks/useCollectionLabels.js',import.meta.url),'utf8')
        .replace(/^import .*$/gm,'').replace('export function','function');
    let index=0, finish;
    const state=[['NANTES'],'NANTES',[],'',false];
    const useState=()=>{const i=index++;return [state[i],value=>state[i]=value]};
    const hook=Function('useState','useRef','useEffect','filterProductsByCollection','matchCollection','collectionLabels',
        source+'\nreturn useCollectionLabels;')(useState,()=>({current:0}),()=>{},()=>new Promise(resolve=>{finish=resolve}),matchCollection,collectionLabels);
    const model=hook('test',true,false);
    const pending=model.search();
    model.change('Otra');
    finish([item(1)]);
    await pending;
    assert.deepEqual(state,[['NANTES'],'Otra',[],'',false]);
});

test('Rafias y papeles disponibles igual que en Lotes',()=>{
    for (const codtipo of ['103','111','112']) {
        const coleccion = codtipo === '103' ? 'KANNATURA' : 'COLONY WALLPAPER';
        const row = item(1,{codtipo,coleccion});
        assert.deepEqual(collectionLabels([row,row],coleccion),[row]);
    }
});
test('Fallo de red controlado sin mostrar una colección vacía',async()=>{
    const source=readFileSync(new URL('../../src/hooks/useCollectionLabels.js',import.meta.url),'utf8')
        .replace(/^import .*$/gm,'').replace('export function','function');
    let index=0;
    const state=[['NANTES'],'NANTES',[],'',false];
    const useState=()=>{const i=index++;return [state[i],value=>state[i]=value]};
    const hook=Function('useState','useRef','useEffect','filterProductsByCollection','matchCollection','collectionLabels',
        source+'\nreturn useCollectionLabels;')(useState,()=>({current:0}),()=>{},async()=>{throw new TypeError('Failed to fetch')},matchCollection,collectionLabels);
    await hook('test',true,false).search();
    assert.match(state[3],/conectar con el servidor/);
    assert.equal(state[4],false);
});
