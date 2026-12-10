import 'dotenv/config';
import pool from '../db/pool.js';
import { ensureUserAccessSchema } from '../services/userAccessMigrations.js';

try {
    // Ejecutado de forma explícita, nunca depende de APP_SCHEMA_MODE.
    await ensureUserAccessSchema(pool, { mode: 'automatic' });
    console.log('✅ Esquema de permisos por usuario preparado.');
} catch (error) {
    console.error('❌ Error preparando permisos por usuario:', error.message);
    process.exitCode = 1;
} finally {
    await pool.end();
}
