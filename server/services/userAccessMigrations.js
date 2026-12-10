import { getSchemaMode } from "./schemaMode.js";

/** Comprueba estructura sin modificar la base de datos. */
export async function verifyUserAccessSchema(pool) {
    try {
        await pool.query('SELECT route_access FROM usuarios LIMIT 0');
        return true;
    } catch (error) {
        const wrapped = new Error('Permisos por usuario: falta el esquema o no es accesible. Ejecuta la migración antes de arrancar en modo verify.');
        wrapped.code = 'USER_ACCESS_SCHEMA_NOT_READY';
        wrapped.cause = error;
        throw wrapped;
    }
}

export async function ensureUserAccessSchema(pool, { mode = getSchemaMode() } = {}) {
    if (mode === 'verify') return verifyUserAccessSchema(pool);
    if (mode !== 'automatic') throw new Error('Modo de migración desconocido.');
    await pool.query(`
        ALTER TABLE usuarios
        ADD COLUMN IF NOT EXISTS route_access JSONB NOT NULL DEFAULT '{}'::jsonb;
    `);

    await pool.query(`
        UPDATE usuarios
        SET route_access = '{}'::jsonb
        WHERE route_access IS NULL;
    `);
}
