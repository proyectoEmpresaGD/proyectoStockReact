import { emptyFairClient } from '../../../shared/feriasClientFields.js';

// External recognition is advisory: only known fields may fill empty values.
export function mergeDetectedClientFields(current, fields) {
    const allowed = emptyFairClient();
    const detected = Object.entries(fields || {}).filter(([key, value]) =>
        typeof value === 'string' && value.trim() && Object.hasOwn(allowed, key)
        && !String(current[key] ?? '').trim());
    return { ...current, ...Object.fromEntries(detected) };
}

// Only replace fields previously filled by OCR and still untouched by the operator.
export function reconcileCardReading(current, fields, previousAuto = {}) {
    const allowed = emptyFairClient();
    const client = {...current};
    const auto = {};
    for (const key of Object.keys(allowed)) {
        const value = typeof fields?.[key] === 'string' ? fields[key].trim() : '';
        const wasAuto = Object.hasOwn(previousAuto,key) && current[key] === previousAuto[key];
        if (value && (!String(current[key] ?? '').trim() || wasAuto)) {
            client[key] = value; auto[key] = value;
        } else if (wasAuto) {
            // Do not silently retain unread values from a different photograph.
            client[key] = '';
        }
    }
    return {client,auto};
}
