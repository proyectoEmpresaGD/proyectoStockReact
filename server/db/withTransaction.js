// A single checked-out connection; never retry a transaction automatically.
export async function withTransaction(pool, operation) {
    const client = await pool.connect();
    let begun = false;
    let discard = false;
    try {
        await client.query('BEGIN');
        begun = true;
        const result = await operation(client);
        await client.query('COMMIT');
        begun = false;
        return result;
    } catch (error) {
        if (begun) {
            try { await client.query('ROLLBACK'); }
            catch { discard = true; }
        } else {
            discard = true;
        }
        throw error;
    } finally {
        client.release(discard ? true : undefined);
    }
}
