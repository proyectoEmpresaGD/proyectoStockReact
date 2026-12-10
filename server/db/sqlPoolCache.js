/** Cache de conexiones, no de consultas. Nunca reejecuta operaciones SQL. */
export function createSqlPoolCache({ onPoolError = () => {} } = {}) {
    const pending = new Map();
    return async function acquire(key, createPool) {
        let entry = pending.get(key);
        if (!entry) {
            entry = Promise.resolve().then(async () => {
                const pool = createPool();
                // node-mssql emite errores de conexiones ociosas; no cerrar un pool
                // activo ni repetir consultas a raíz de este evento.
                pool.on('error', () => onPoolError());
                try {
                    await pool.connect();
                    return pool;
                } catch (error) {
                    try { await pool.close(); } catch { /* conservar error original */ }
                    throw error;
                }
            });
            pending.set(key, entry);
        }
        try {
            const pool = await entry;
            if (pool.connected === false) {
                throw new Error('Pool SQL Server desconectado. Vuelva a intentar la operación.');
            }
            return pool;
        } catch (error) {
            // Una petición antigua no debe eliminar una conexión más reciente.
            if (pending.get(key) === entry) pending.delete(key);
            throw error;
        }
    };
}
