import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable, Writable, PassThrough } from 'node:stream';
import { readFileSync } from 'node:fs';
import { verifyUploadSelectionError, VERIFY_MAX_FILE_BYTES, VERIFY_MAX_BODY_BYTES, VERIFY_MAX_TOTAL_BYTES } from '../../shared/verifyUploadLimits.js';
import { parseVerifyMultipart } from '../../server/utils/verifyMultipart.js';
import { requireAdmin } from '../../server/middlewares/requireAdmin.js';
import { requireRouteAccess } from '../../server/middlewares/requireRouteAccess.js';
const read = p => readFileSync(new URL('../../'+p, import.meta.url), 'utf8');
const pdf = Buffer.from('%PDF-1.7\n%%EOF');
function request(chunks = [], headers = {}) { const req = Readable.from(chunks); req.headers = headers; return req; }
function fakeParser(actions) {
    return options => new Writable({ write(_chunk,_encoding,cb){cb();}, final(cb){actions(this, options);cb();} });
}
function emitFile(parser, bytes=pdf, info={filename:'presupuesto.pdf',mimeType:'application/pdf'}, name='files') {
    // Synchronous mock of Busboy events; real Busboy integration remains required.
    const file = new PassThrough();
    parser.emit('file',name,file,info);
    file.emit('data',bytes);file.emit('end');
}
const fixture = (size = 20) => ({name:'presupuesto.pdf',type:'application/pdf',size});
test('validación UX: tamaño, cantidad, total y formato',()=>{
    assert.equal(verifyUploadSelectionError([fixture(VERIFY_MAX_FILE_BYTES)]),'');
    assert.ok(verifyUploadSelectionError([fixture(VERIFY_MAX_FILE_BYTES+1)]));
    assert.ok(verifyUploadSelectionError(Array.from({length:11},()=>fixture())));
    assert.ok(verifyUploadSelectionError(Array.from({length:4},()=>fixture(VERIFY_MAX_FILE_BYTES))));
    assert.ok(verifyUploadSelectionError([{...fixture(),name:'test.exe'}]));
    assert.ok(verifyUploadSelectionError([fixture(0)]));
});
test('lector acepta PDF y comunica límites al parser',async()=>{
    const result=await parseVerifyMultipart(request(),fakeParser((p,o)=>{assert.equal(o.limits.files,10); assert.equal(o.limits.fileSize,VERIFY_MAX_FILE_BYTES+1);emitFile(p);}));
    assert.deepEqual(result.files[0].buffer,pdf);
});
test('cuerpo con Content-Length excesivo no crea parser',async()=>{
    await assert.rejects(parseVerifyMultipart(request([] ,{'content-length':String(VERIFY_MAX_BODY_BYTES+1)}),()=>assert.fail()),{status:413});
});
test('cuerpo sin Content-Length también se limita',async()=>{
    const req=request([Buffer.alloc(VERIFY_MAX_BODY_BYTES+1)]);
    await assert.rejects(parseVerifyMultipart(req,fakeParser(()=>{})),{status:413});
});
test('rechaza archivo demasiado grande sin aceptar una parte truncada',async()=>{
    await assert.rejects(parseVerifyMultipart(request(),fakeParser(p=>emitFile(p,Buffer.alloc(VERIFY_MAX_FILE_BYTES+1)))),{status:413});
});
test('rechaza exceso total de archivos aun con límites individuales',async()=>{
    const chunk=Buffer.alloc(VERIFY_MAX_FILE_BYTES);pdf.copy(chunk);
    await assert.rejects(parseVerifyMultipart(request(),fakeParser(p=>{for(let i=0;i<4;i++)emitFile(p,chunk);})),{status:413});
    assert.ok(VERIFY_MAX_TOTAL_BYTES<4*VERIFY_MAX_FILE_BYTES);
});
test('rechaza MIME, extensión, firma y campo inválidos',async()=>{
    for(const action of [p=>emitFile(p,pdf,{filename:'x.exe',mimeType:'application/pdf'}),p=>emitFile(p,Buffer.from('not pdf')),p=>emitFile(p,pdf,{filename:'x.pdf',mimeType:'text/html'}),p=>emitFile(p,pdf,undefined,'unknown')])
        await assert.rejects(parseVerifyMultipart(request(),fakeParser(action)),{status:400});
});
test('rechaza límites de partes y campos y selección vacía',async()=>{
    for(const event of ['filesLimit','fieldsLimit','partsLimit']) await assert.rejects(parseVerifyMultipart(request(),fakeParser(p=>p.emit(event))),{status:413});
    await assert.rejects(parseVerifyMultipart(request(),fakeParser(()=>{})),{status:400});
});
function check(middleware,user){let status=200,passed=false;middleware({user},{status(n){status=n;return this;},json(){}},()=>{passed=true;});return {status,passed};}
test('escritura de pedidos reservada a admin, consultas conservadas',()=>{
    assert.equal(check(requireAdmin,{role:'comercial'}).status,403);
    assert.equal(check(requireAdmin,{role:'admin'}).passed,true);
    const routes=read('server/routes/pedventa.js');
    for(const verb of ['post','patch','delete'])assert.match(routes,new RegExp(`router\\.${verb}\\([^\\n]+canAccessClients, requireAdmin`));
    assert.match(routes,/router.get\('\/count', canReadOrders/);
});
test('verificación de presupuestos respeta acceso individual',()=>{
    const guard=requireRouteAccess('/comprobacionExcel','ventas');
    assert.equal(check(guard,undefined).status,401);
    assert.equal(check(guard,{role:'ventas'}).passed,true);
    assert.equal(check(guard,{role:'ventas',route_access:{'/comprobacionExcel':'deny'}}).status,403);
    assert.equal(check(guard,{role:'user',route_access:{'/comprobacionExcel':'allow'}}).passed,true);
    assert.match(read('server/routes/verify.js'),/authMiddleware, requireRouteAccess\('\/comprobacionExcel', 'ventas'\)/);
});
test('adjuntos estáticos no publicados, HTML escapado y cabeceras reforzadas',()=>{
    const index=read('server/index.js');
    assert.doesNotMatch(index,/app.use\(['"]\/uploads/);
    assert.match(index,/escapeHtml\(v.cliente_nombre\)/);assert.match(index,/escapeHtml\(v.creado_por\)/);
    assert.doesNotMatch(index,/console.error\(err.stack\)/);
    assert.match(read('server/middlewares/securityHeaders.js'),/X-Frame-Options', 'SAMEORIGIN'/);
    assert.ok(JSON.parse(read('vercel.json')).headers[0].headers.some(h=>h.key==='X-Frame-Options'&&h.value==='SAMEORIGIN'));
});
