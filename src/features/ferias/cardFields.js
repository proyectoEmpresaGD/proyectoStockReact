import { emptyFairClient } from '../../../shared/feriasClientFields.js';

// External recognition is advisory: only known fields may fill empty values.
export function mergeDetectedClientFields(current, fields) {
    const allowed = emptyFairClient();
    const detected = Object.entries(fields || {}).filter(([key, value]) =>
        typeof value === 'string' && value.trim() && Object.hasOwn(allowed, key)
        && !String(current[key] ?? '').trim());
    return { ...current, ...Object.fromEntries(detected) };
}
