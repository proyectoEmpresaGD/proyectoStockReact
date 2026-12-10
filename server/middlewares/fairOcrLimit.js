// Per-instance guard: no personal data or image contents are retained.
export function createFairOcrLimit({now = Date.now, windowMs = 60_000, limit = 12, maxUsers = 5000, maxConcurrent = 8} = {}) {
    const users = new Map();
    let active = 0;
    return async (req, res, action) => {
        const id = String(req.user?.id ?? '');
        if (!id) return res.status(401).json({message:'Inicia sesión para leer la tarjeta.'});
        const time = now();
        for (const [key, state] of users) if (state.until <= time && !state.active) users.delete(key);
        let state = users.get(id);
        const reject = (seconds) => {
            res.setHeader('Retry-After', String(seconds));
            return res.status(429).json({code:'FERIAS_OCR_LIMIT', message:`El lector está ocupado o has alcanzado el límite temporal. Reintenta en ${seconds} segundos o completa la ficha manualmente.`});
        };
        if (active >= maxConcurrent || state?.active) return reject(5);
        if (!state && users.size >= maxUsers) return reject(60);
        if (!state || state.until <= time) { state = {until:time+windowMs,count:0,active:false}; users.set(id,state); }
        if (state.count >= limit) return reject(Math.max(1,Math.ceil((state.until-time)/1000)));
        state.count++; state.active=true; active++;
        try { return await action(); } finally { state.active=false; active--; }
    };
}
