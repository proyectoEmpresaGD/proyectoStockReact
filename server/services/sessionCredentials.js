import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const SID = /^[a-f0-9]{32}$/;
const RECORD = /^v1:([a-f0-9]{32}):([a-f0-9]{64})$/;
export const newSessionId = () => randomBytes(16).toString('hex');
export const sessionPrefix = (sid) => `v1:${sid}:`;
export function sessionRecord(sid, token) {
    if (!SID.test(sid) || typeof token !== 'string' || !token) throw new Error('Invalid session credentials');
    return sessionPrefix(sid) + createHash('sha256').update(token).digest('hex');
}
export function isCurrentSession(user, sid) {
    return typeof sid === 'string' && SID.test(sid) && user?.active_session === true &&
        typeof user.refresh_token === 'string' && RECORD.exec(user.refresh_token)?.[1] === sid;
}
export function matchesRefresh(user, sid, token) {
    if (!isCurrentSession(user, sid) || typeof token !== 'string' || !token) return false;
    return timingSafeEqual(Buffer.from(user.refresh_token), Buffer.from(sessionRecord(sid, token)));
}
