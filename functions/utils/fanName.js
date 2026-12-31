const UNNAMED = 'Taraftar';

/**
 * "Taraftar 4821" for an account without a name. The number comes from the
 * account, so it is the same everywhere and tells such fans apart, but the
 * account cannot be read back from it.
 */
const toNumberedName = (uid) => {
    let hash = 0x811c9dc5;
    for (const letter of String(uid)) hash = Math.imul(hash ^ letter.codePointAt(0), 0x01000193) >>> 0;
    return `${UNNAMED} ${1000 + (hash % 9000)}`;
};

/** The whole account name, for the admin only. */
const toFanName = (name, uid) => String(name || '').trim() || toNumberedName(uid);

/** Shortens a Google display name to "First L." for the public leaderboard. */
const toPublicName = (name, uid) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    // Predictions saved before the numbers hold the bare word.
    if (parts.length === 0 || (parts.length === 1 && parts[0] === UNNAMED)) return toNumberedName(uid);
    const first = parts[0].slice(0, 20);
    return parts.length > 1 ? `${first} ${parts[parts.length - 1].charAt(0).toLocaleUpperCase('tr-TR')}.` : first;
};

/** The name to score with: numbers a fan whose saved prediction holds no name. */
const toScoredName = (savedName, uid) => (!savedName || savedName === UNNAMED ? toNumberedName(uid) : savedName);

module.exports = { toFanName, toPublicName, toScoredName };
