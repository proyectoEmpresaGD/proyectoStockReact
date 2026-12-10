import { isValidISODateString } from './laborCalendar.js';

export function clampFiniteNumber(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
}

// Normaliza respuestas “raras” para evitar crashes (p.ej. si alguien devuelve {payload: ...} o undefined)
export function normalizeApiResult(result, fallback) {
    if (result === null || result === undefined) return fallback;

    // Si te devuelven { payload: ... }
    if (typeof result === 'object' && result && 'payload' in result) {
        const p = result.payload;
        return p === undefined ? fallback : p;
    }

    // Si te devuelven { data: ... }
    if (typeof result === 'object' && result && 'data' in result) {
        const d = result.data;
        return d === undefined ? fallback : d;
    }

    return result;
}

export function indexValueByISO(rows, field = 'total') {
    const map = new Map();
    (rows || []).forEach((r) => {
        const k = r?.period ? String(r.period).slice(0, 10) : r?.label ? String(r.label).slice(0, 10) : '';
        if (!isValidISODateString(k)) return;
        const v = clampFiniteNumber(r?.[field], 0);
        map.set(k, v);
    });
    return map;
}

export function indexTotalsByISO(rows) {
    return indexValueByISO(rows, 'total');
}

export function axisTicksX(dateList, tickCount) {
    if (!dateList.length) return [];
    const n = dateList.length;
    const ticks = [];
    const count = Math.min(tickCount, n);
    for (let i = 0; i < count; i++) {
        const idx = Math.round((i / Math.max(count - 1, 1)) * (n - 1));
        ticks.push({ idx, date: dateList[idx] });
    }
    const seen = new Set();
    return ticks.filter((t) => {
        if (seen.has(t.idx)) return false;
        seen.add(t.idx);
        return true;
    });
}

export function buildChartDomain(pointGroups) {
    const values = (pointGroups || [])
        .flat()
        .map((p) => clampFiniteNumber(p?.y, 0))
        .filter(Number.isFinite);

    const minValue = Math.min(0, ...values);
    const maxValue = Math.max(1, ...values);

    if (minValue === maxValue) {
        return { minValue: 0, maxValue: Math.max(1, maxValue) };
    }

    const padding = Math.max((maxValue - minValue) * 0.08, 1);
    return {
        minValue: minValue < 0 ? minValue - padding : 0,
        maxValue: maxValue + padding,
    };
}

export function valueToChartY(value, height, pad, domain) {
    const innerH = height - pad.t - pad.b;
    const minValue = clampFiniteNumber(domain?.minValue, 0);
    const maxValue = Math.max(minValue + 1, clampFiniteNumber(domain?.maxValue, 1));
    const normalized = (clampFiniteNumber(value, 0) - minValue) / (maxValue - minValue);
    return pad.t + (1 - normalized) * innerH;
}

export function makePath(points, width, height, pad, domainOverride = null) {
    const innerW = width - pad.l - pad.r;
    if (!points.length) return '';

    const domain = domainOverride || buildChartDomain([points]);

    return points
        .map((p, idx) => {
            const x = pad.l + (idx / Math.max(points.length - 1, 1)) * innerW;
            const y = valueToChartY(p.y, height, pad, domain);
            return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
        })
        .join(' ');
}

export function getSvgViewBoxX(evt, viewBoxWidth) {
    const svg = evt.currentTarget;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return 0;
    const clientX = evt.clientX ?? evt.nativeEvent?.clientX ?? 0;
    const localX = clientX - rect.left;
    return (localX / rect.width) * viewBoxWidth;
}

export function sumPoints(points) {
    return (points || []).reduce((acc, p) => acc + clampFiniteNumber(p?.y, 0), 0);
}

export function lastNonZeroPoint(points) {
    for (let i = (points || []).length - 1; i >= 0; i--) {
        const y = clampFiniteNumber(points[i]?.y, 0);
        if (y !== 0) return points[i];
    }
    return null;
}

export function countDaysWithSales(points) {
    return (points || []).reduce((acc, p) => acc + (clampFiniteNumber(p?.y, 0) > 0 ? 1 : 0), 0);
}

