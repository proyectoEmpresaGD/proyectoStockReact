// A missing key is not a successful lookup (the API returns {} on failure).
// An explicit null is a successful lookup with no estimated date.
export function acceptEstimatedDates({ codes, data, completedCodes, currentCodes, signal }) {
    if (signal.aborted || completedCodes !== currentCodes || !data || typeof data !== 'object' || Array.isArray(data)) return null;
    const entries = [];
    for (const code of codes) {
        if (!Object.hasOwn(data, code)) continue;
        completedCodes.add(code);
        entries.push([code, data[code]]);
    }
    return Object.fromEntries(entries);
}
