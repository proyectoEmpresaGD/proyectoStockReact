import test from 'node:test';
import assert from 'node:assert/strict';
import { postgresConnectionOptions, sqlServerTlsOptions } from '../../server/db/connectionSecurity.js';

const SAMPLE_URL = 'postgresql://operador:fake-password@db.example.invalid:5432/app?sslmode=require&application_name=stock';

test('PostgreSQL en producción fuerza verify-full, incluso con sslmode débil', () => {
    for (const mode of ['require', 'prefer', 'disable', 'no-verify']) {
        const options = postgresConnectionOptions(SAMPLE_URL.replace('sslmode=require', `sslmode=${mode}`), { production: true });
        assert.equal(new URL(options.connectionString).searchParams.get('sslmode'), 'verify-full');
        assert.deepEqual(options.ssl, { rejectUnauthorized: true });
        assert.equal(new URL(options.connectionString).searchParams.get('application_name'), 'stock');
        assert.equal(new URL(options.connectionString).hostname, 'db.example.invalid');
    }
});

test('PostgreSQL conserva comportamiento de desarrollo sin abrir conexiones', () => {
    assert.deepEqual(postgresConnectionOptions(SAMPLE_URL), { connectionString: SAMPLE_URL, ssl: false });
});

test('PostgreSQL en producción no acepta URL no válida y no vuelca secretos', () => {
    for (const url of ['not-a-url', 'https://db.example.invalid', 'postgres:///db']) {
        assert.throws(() => postgresConnectionOptions(url, { production: true }), /DATABASE_URL/);
    }
});

test('SQL Server conserva legacy si no se ha aprobado TLS y permite activar verificación', () => {
    assert.deepEqual(sqlServerTlsOptions({}).options, { encrypt: false, trustServerCertificate: true });
    assert.deepEqual(sqlServerTlsOptions({ DB_SQLSERVER_TLS_MODE: 'verify' }).options, { encrypt: true, trustServerCertificate: false });
    assert.throws(() => sqlServerTlsOptions({ DB_SQLSERVER_TLS_MODE: 'skip-checks' }), /DB_SQLSERVER_TLS_MODE/);
});
