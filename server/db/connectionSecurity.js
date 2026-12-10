/**
 * Configuraciones TLS verificables y testeables sin abrir conexiones.
 * No registrar nunca la URL: contiene credenciales de PostgreSQL.
 */
export function postgresConnectionOptions(connectionString, { production = false } = {}) {
    if (!production) {
        // Compatibilidad con el entorno local histórico.
        return { connectionString, ssl: false };
    }

    let parsed;
    try {
        parsed = new URL(connectionString);
    } catch {
        throw new Error('DATABASE_URL no es una URL PostgreSQL válida.');
    }
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || !parsed.hostname) {
        throw new Error('DATABASE_URL debe indicar un servidor PostgreSQL válido.');
    }

    // node-postgres prioriza los parámetros ssl* de connectionString sobre
    // `ssl` del Pool. Reescribir el modo es necesario: sslmode=require no
    // garantiza una política estable de validación de certificados entre versiones.
    parsed.searchParams.set('sslmode', 'verify-full');
    return {
        connectionString: parsed.toString(),
        ssl: { rejectUnauthorized: true },
    };
}

/**
 * SQL Server puede emplear certificados propios en instalaciones antiguas.
 * No cambiamos las conexiones históricas sin probar primero su infraestructura.
 * DB_SQLSERVER_TLS_MODE=verify activa cifrado y validación completos.
 */
export function sqlServerTlsOptions(env = process.env) {
    const mode = String(env.DB_SQLSERVER_TLS_MODE || 'legacy').trim().toLowerCase();
    if (!['legacy', 'verify'].includes(mode)) {
        throw new Error('DB_SQLSERVER_TLS_MODE debe ser legacy o verify.');
    }
    return {
        mode,
        options: mode === 'verify'
            ? { encrypt: true, trustServerCertificate: false }
            : { encrypt: false, trustServerCertificate: true },
    };
}
