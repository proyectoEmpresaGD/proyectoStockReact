import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getSchemaMode } from '../../server/services/schemaMode.js';
import { ensureUserAccessSchema, verifyUserAccessSchema } from '../../server/services/userAccessMigrations.js';
import { verifyJornadaSchema } from '../../server/services/jornadaMigrations.js';

const jornadaTables = [
    'jornada_eventos', 'jornada_incidencias', 'jornada_configuraciones',
    'jornada_correcciones', 'jornada_correccion_decisiones',
    'jornada_evento_revisiones', 'jornada_cierres_mensuales',
    'jornada_cierre_reaperturas', 'jornada_auditoria',
    'jornada_politicas_registro', 'jornada_inspeccion_exports',
    'jornada_asignaciones',
];
const migrationsDir = new URL('../../server/db/migrations/', import.meta.url);
const migrationRows = readdirSync(migrationsDir)
    .filter((name) => /^\d+_jornada_.*\.sql$/.test(name))
    .map((filename) => {
        const content = readFileSync(new URL(filename, migrationsDir), 'utf8')
            .replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
        return { filename, checksum: createHash('sha256').update(content).digest('hex') };
    });

function mockJornadaPool({ incomplete = false, checksumMismatch = false } = {}) {
    const sqlCalls = [];
    let released = 0;
    const pool = { async connect() {
        return {
            async query(sql) {
                sqlCalls.push(sql.trim());
                if (sql.includes('information_schema.tables')) {
                    return { rows: jornadaTables.slice(0, incomplete ? 5 : undefined).map((table_name) => ({ table_name })) };
                }
                if (sql.includes('FROM jornada_schema_migrations')) {
                    return { rows: checksumMismatch
                        ? [{ ...migrationRows[0], checksum: 'invalid' }, ...migrationRows.slice(1)]
                        : migrationRows };
                }
                throw new Error(`SQL inesperado: ${sql}`);
            },
            release() { released++; },
        };
    } };
    return { pool, sqlCalls, get released() { return released; } };
}

test('El modo de migraciones es automático por defecto y verifica opciones', () => {
    assert.equal(getSchemaMode({}), 'automatic');
    assert.equal(getSchemaMode({ APP_SCHEMA_MODE: 'verify' }), 'verify');
    assert.throws(() => getSchemaMode({ APP_SCHEMA_MODE: 'dangerous' }), /APP_SCHEMA_MODE/);
});

test('Permisos de usuario en modo verify solo hacen lectura', async () => {
    const calls = [];
    const pool = { async query(sql) { calls.push(sql); return { rows: [] }; } };
    assert.equal(await ensureUserAccessSchema(pool, { mode: 'verify' }), true);
    assert.deepEqual(calls, ['SELECT route_access FROM usuarios LIMIT 0']);
});

test('Permisos en verify detectan esquema ausente y permiten diagnóstico', async () => {
    const pool = { async query() { throw new Error('column does not exist'); } };
    await assert.rejects(verifyUserAccessSchema(pool), { code: 'USER_ACCESS_SCHEMA_NOT_READY' });
});

test('Jornada en modo verify comprueba tablas y checksums sin escrituras', async () => {
    const fixture = mockJornadaPool();
    assert.equal(await verifyJornadaSchema(fixture.pool), true);
    assert.equal(fixture.released, 1);
    assert.equal(fixture.sqlCalls.length, 2);
    assert.ok(fixture.sqlCalls.every((sql) => /^SELECT\b/i.test(sql)));
});

test('Jornada en modo verify detecta tablas ausentes y libera conexión', async () => {
    const fixture = mockJornadaPool({ incomplete: true });
    await assert.rejects(verifyJornadaSchema(fixture.pool), { code: 'JORNADA_SCHEMA_INCOMPLETE' });
    assert.equal(fixture.released, 1);
});

test('Jornada en modo verify detecta migraciones discrepantes y libera conexión', async () => {
    const fixture = mockJornadaPool({ checksumMismatch: true });
    await assert.rejects(verifyJornadaSchema(fixture.pool), { code: 'JORNADA_SCHEMA_NOT_READY' });
    assert.equal(fixture.released, 1);
});

test('El modo automático de permisos conserva sus dos consultas originales', async () => {
    const calls = [];
    const pool = { async query(sql) { calls.push(sql); return { rows: [] }; } };
    await ensureUserAccessSchema(pool, { mode: 'automatic' });
    assert.equal(calls.length, 2);
    assert.match(calls[0], /ALTER TABLE usuarios/);
    assert.match(calls[1], /UPDATE usuarios/);
});
