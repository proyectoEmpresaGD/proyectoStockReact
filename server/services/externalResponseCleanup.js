// Cancel unread data without waiting indefinitely for an upstream cancellation.
// Cleanup must never hide the original transport or validation failure.
export function discardReader(reader) {
    try { Promise.resolve(reader?.cancel()).catch(() => {}); } catch { /* best effort */ }
}
export function discardResponseBody(response) {
    try { Promise.resolve(response?.body?.cancel()).catch(() => {}); } catch { /* best effort */ }
}
