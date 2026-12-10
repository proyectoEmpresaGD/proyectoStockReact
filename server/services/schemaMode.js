/**
 * automatic: comportamiento existente (crea/actualiza esquemas al iniciar).
 * verify: modo de despliegue administrado (solo SELECT en arranque y rutas).
 */
export function getSchemaMode(env = process.env) {
    const mode = String(env.APP_SCHEMA_MODE || 'automatic').trim().toLowerCase();
    if (!['automatic', 'verify'].includes(mode)) {
        throw new Error('APP_SCHEMA_MODE debe ser automatic o verify.');
    }
    return mode;
}
