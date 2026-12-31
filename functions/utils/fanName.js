const UNNAMED = 'Taraftar';

/** Accounts without a name; predictions saved for them before the numbers hold the bare word. */
const isUnnamed = (name) => ['', UNNAMED].includes(String(name || '').trim());

const toNumberedName = (number) => `${UNNAMED} ${number}`;

/** Shortens a Google display name to "First L." for the public leaderboard. */
const toPublicName = (name) => {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return UNNAMED;
    const first = parts[0].slice(0, 20);
    return parts.length > 1 ? `${first} ${parts[parts.length - 1].charAt(0).toLocaleUpperCase('tr-TR')}.` : first;
};

module.exports = { isUnnamed, toNumberedName, toPublicName };
