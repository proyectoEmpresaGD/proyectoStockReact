const DEFAULT_PASSWORD_LENGTH = 12;

// Rejection sampling avoids modulo bias, including in the Fisher–Yates shuffle.
function randomIndex(max) {
    const sample = new Uint32Array(1);
    const limit = 2 ** 32 - (2 ** 32 % max);
    do { globalThis.crypto.getRandomValues(sample); } while (sample[0] >= limit);
    return sample[0] % max;
}

export const generatePassword = (passwordLength = DEFAULT_PASSWORD_LENGTH) => {
    if (!Number.isSafeInteger(passwordLength) || passwordLength < 0 || passwordLength > 4096) throw new RangeError('Invalid password length');
    const groups = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '@#$%&*-_'];
    const all = groups.join('');
    const chars = groups.map(group => group[randomIndex(group.length)]);
    const length = Math.max(passwordLength, chars.length);
    while (chars.length < length) chars.push(all[randomIndex(all.length)]);
    for (let i = chars.length - 1; i > 0; i--) {
        const j = randomIndex(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
};
