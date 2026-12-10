import { sqlServerTlsOptions } from "./connectionSecurity.js";

import { createSqlPoolCache } from "./sqlPoolCache.js";

const acquirePool = createSqlPoolCache({
    onPoolError: () => console.warn("[SQL Server] Error de conexión del pool."),
});
let sqlModulePromise;
let legacyTlsWarningShown = false;

async function loadSqlModule() {
    if (!sqlModulePromise) {
        sqlModulePromise = import('mssql').catch(() => null);
    }
    return sqlModulePromise;
}

function buildConfig(databaseOverride) {
    const user = process.env.DB_USER;
    const password = process.env.DB_PASSWORD;
    const server = process.env.DB_SERVER;

    const database = databaseOverride || process.env.DB_NAME || 'CJMW_Web';

    if (!user || !password || !server) return null;

    const tls = sqlServerTlsOptions();
    if (process.env.NODE_ENV === 'production' && tls.mode === 'legacy' && !legacyTlsWarningShown) {
        legacyTlsWarningShown = true;
        console.warn('SQL Server TLS: conexión legacy detectada. Verificar el certificado en staging y configurar DB_SQLSERVER_TLS_MODE=verify.');
    }

    return {
        user,
        password,
        server,
        database,
        options: {
            ...tls.options,
            enableArithAbort: true,
        },
        pool: {
            max: 10,
            min: 0,
            idleTimeoutMillis: 30000,
        },
    };
}

/**
 * Devuelve cliente a SQL Server.
 * - Sin opts.database => usa DB_NAME (por defecto CJMW_Web)
 * - Con opts.database => usa pool separado cacheado para esa BD (CJMW_202601, etc.)
 */
export async function getSqlServerClient(opts = {}) {
    const mod = await loadSqlModule();
    if (!mod?.default) return null;

    const db = opts.database || null;
    const key = db || '__default__';

    const config = buildConfig(db);
    if (!config) return null;
    const pool = await acquirePool(key, () => new mod.default.ConnectionPool(config));
    return { pool, sql: mod.default, database: db || (process.env.DB_NAME || 'CJMW_Web') };
}
