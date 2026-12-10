import { useEffect, useState } from 'react';
import { EMPTY_HOME_INDICATORS, fetchHomeIndicators } from '../services/homeIndicatorsClient.js';

export function useHomeIndicators({ token, enabled }) {
    const [retryIndex, setRetryIndex] = useState(0);
    const [snapshot, setSnapshot] = useState(null);

    useEffect(() => {
        if (!enabled || !token) { setSnapshot(null); return; }
        const controller = new AbortController();
        setSnapshot(null);
        fetchHomeIndicators({ token, signal: controller.signal, apiBase: import.meta.env.VITE_API_BASE_URL || '' })
            .then(result => {
                if (!controller.signal.aborted) setSnapshot({ token, retryIndex, ...result });
            })
            .catch(error => {
                if (!controller.signal.aborted && error?.name !== 'AbortError') {
                    setSnapshot({ token, retryIndex, values: EMPTY_HOME_INDICATORS, failed: Object.keys(EMPTY_HOME_INDICATORS) });
                }
            });
        return () => controller.abort();
    }, [token, enabled, retryIndex]);

    // Do not display a previous token's data even before the effect cleanup runs.
    const current = enabled && token && snapshot?.token === token && snapshot.retryIndex === retryIndex ? snapshot : null;
    return {
        values: current?.values || EMPTY_HOME_INDICATORS,
        hasError: Boolean(current?.failed.length),
        isLoading: Boolean(enabled && token && !current),
        retry: () => setRetryIndex(index => index + 1),
    };
}
