// Verify the application claims after cryptographic JWT verification.
// Access tokens issued before 6D have no kind; retain their compatibility.
export function validSessionClaims(claims, kind) {
    if (!claims || typeof claims !== 'object' || Array.isArray(claims)) return false;
    if (kind !== 'access' && kind !== 'refresh') return false;
    if (kind === 'refresh' ? claims.kind !== 'refresh' : claims.kind !== undefined && claims.kind !== 'access') return false;
    const id = claims.id;
    if (!(typeof id === 'number' && Number.isSafeInteger(id) && id > 0) &&
        !(typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id))) return false;
    return typeof claims.sid === 'string' && /^[a-f0-9]{32}$/.test(claims.sid) &&
        Number.isSafeInteger(claims.exp) && claims.exp > 0;
}
