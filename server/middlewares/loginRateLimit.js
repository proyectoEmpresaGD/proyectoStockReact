import { createHash } from 'node:crypto';

// Per-process protection. Use a shared gateway/store for distributed deployments.
export function createLoginRateLimit({ now = Date.now, windowMs = 60_000, ipLimit = 40, pairLimit = 8, maxKeys = 20000 } = {}) {
    const buckets = new Map();
    let sweepAt = 0;
    return (req, res, next) => {
        const time = now();
        if (time >= sweepAt) {
            for (const [key, bucket] of buckets) if (bucket.until <= time) buckets.delete(key);
            sweepAt = time + windowMs;
        }
        // Never trust a raw client-supplied forwarding header.
        const ip = req.ip || req.socket?.remoteAddress || 'unknown';
        const username = typeof req.body?.username === 'string' ? req.body.username.slice(0, 160).trim().toLowerCase() : '';
        const digest = createHash('sha256').update(JSON.stringify([ip, username])).digest('hex');
        const keys = [[`ip:${ip}`, ipLimit], [`pair:${digest}`, pairLimit]];
        const entries = keys.map(([key, limit]) => {
            const previous = buckets.get(key);
            return { key, limit, bucket: previous && previous.until > time ? previous : { count: 0, until: time + windowMs } };
        });
        const blocked = entries.filter(({ bucket, limit }) => bucket.count >= limit);
        if (blocked.length || buckets.size + entries.filter(({key}) => !buckets.has(key)).length > maxKeys) {
            const seconds = blocked.length ? Math.max(...blocked.map(({bucket}) => Math.ceil((bucket.until - time) / 1000))) : Math.ceil(windowMs / 1000);
            res.setHeader('Retry-After', String(seconds));
            return res.status(429).json({ message: 'Demasiados intentos de acceso. Inténtalo de nuevo en unos segundos.', retryAfter: seconds });
        }
        for (const {key, bucket} of entries) { bucket.count++; buckets.set(key, bucket); }
        return next();
    };
}
