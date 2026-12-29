const { toTurkishCountry } = require('./countryNames');

const FENERBAHCE_ESPN_ID = '436';
const YOUTH_TEAM = /\bU-?\d{2}\b/;

/** Istanbul keeps UTC+3 all year. */
const toDay = (at) => {
    const date = new Date(at + 3 * 60 * 60 * 1000);
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
};

/**
 * The season and window a move counts for. Summer begins in the middle of May,
 * when the last matches are played, and belongs to the season that follows.
 * December departures already belong to the winter window.
 */
const toTransferWindow = (at) => {
    const { year, month, day } = toDay(at);
    if (month < 5 || (month === 5 && day < 15)) return { seasonStartYear: year - 1, window: 'winter' };
    return { seasonStartYear: year, window: month === 12 ? 'winter' : 'summer' };
};

/** ESPN writes "2019-2020, 2026-CURRENT"; the last spell is the one that counts. */
const readLastSpell = (seasons) => {
    const spells = String(seasons || '').split(',').map((spell) => spell.trim().match(/^(\d{4})-(\d{4}|CURRENT)$/)).filter(Boolean)
        .map(([, start, end]) => ({ start: Number(start), end: end === 'CURRENT' ? Infinity : Number(end) }));
    return spells.sort((left, right) => right.end - left.end || right.start - left.start)[0] || null;
};

const isNational = (name) => toTurkishCountry(name) !== name || name === 'Türkiye';

/** The club spells of a player in ESPN's team history, without national and youth teams. */
const readClubs = (bio) => (Array.isArray(bio?.teamHistory) ? bio.teamHistory : [])
    .map((team) => ({ id: String(team?.id || ''), name: String(team?.displayName || ''), ...readLastSpell(team?.seasons) }))
    .filter(({ id, name, start }) => id && name && start && !YOUTH_TEAM.test(name) && !isNational(name));

const toClub = (club) => (club ? { clubId: club.id, clubName: club.name } : {});

/** The club a new player came from. Null when two clubs fit, because a wrong one is worse than none. */
const findPreviousClub = (clubs) => {
    const others = clubs.filter(({ id }) => id !== FENERBAHCE_ESPN_ID);
    const best = [...others].sort((left, right) => right.end - left.end || right.start - left.start)[0];
    const isTied = others.some((club) => club !== best && club.end === best.end && club.start === best.start);
    return best && !isTied ? best : null;
};

/** The club a player is at now, or null while ESPN has no newer one than Fenerbahçe. */
const findNextClub = (clubs) => clubs
    .filter(({ id, end }) => id !== FENERBAHCE_ESPN_ID && end === Infinity)
    .sort((left, right) => right.start - left.start)[0] || null;

const findOwnSpell = (clubs) => clubs.find(({ id }) => id === FENERBAHCE_ESPN_ID) || null;

module.exports = { FENERBAHCE_ESPN_ID, findNextClub, findOwnSpell, findPreviousClub, readClubs, toClub, toTransferWindow };
