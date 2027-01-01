const { withDisplayedGoals } = require('./cupLive');

const TURKEY_CUP_UNIQUE_TOURNAMENT_ID = 96;
const SUPER_CUP_UNIQUE_TOURNAMENT_ID = 505;
const TURKEY_CUP_COVERAGE_START_YEAR = 2026;

const asArray = (value) => (Array.isArray(value) ? value : []);

const getTournament = (match) => (
    match?.tournament?.uniqueTournament
    || match?.tournament
    || null
);

const getTournamentName = (match) => String(getTournament(match)?.name || '').trim();

const normalizeTournamentName = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .toLocaleLowerCase('en-US');

const isTurkeyCupMatch = (match) => {
    const tournament = getTournament(match);
    const tournamentId = Number(tournament?.id);
    if (tournamentId === TURKEY_CUP_UNIQUE_TOURNAMENT_ID) return true;

    const normalizedName = normalizeTournamentName(getTournamentName(match));
    return /\b(turkiye kupasi|turkish cup|turkey cup)\b/.test(normalizedName);
};

const isSuperCupMatch = (match) => (
    Number(getTournament(match)?.id) === SUPER_CUP_UNIQUE_TOURNAMENT_ID
    || /\b(tff super kupa|turkish super cup)\b/.test(normalizeTournamentName(getTournamentName(match)))
);

/** The domestic cups ESPN does not cover: Türkiye Kupası and Süper Kupa. */
const isDomesticCupMatch = (match) => isTurkeyCupMatch(match) || isSuperCupMatch(match);

const getSeasonStartYearForTimestamp = (startTimestamp) => {
    const numericTimestamp = Number(startTimestamp);
    if (!Number.isFinite(numericTimestamp)) return null;

    const date = new Date(numericTimestamp * 1000);
    if (!Number.isFinite(date.getTime())) return null;

    const month = date.getUTCMonth();
    const year = date.getUTCFullYear();
    return month >= 6 ? year : year - 1;
};

const isMatchInSeason = (match, seasonStartYear) => (
    getSeasonStartYearForTimestamp(match?.startTimestamp) === Number(seasonStartYear)
);

const getMatchTimestamp = (match) => {
    const timestamp = Number(match?.startTimestamp);
    return Number.isFinite(timestamp) ? timestamp : Number.POSITIVE_INFINITY;
};

const sortMatchesChronologically = (matches) => asArray(matches)
    .filter((match) => match && typeof match === 'object')
    .slice()
    .sort((a, b) => getMatchTimestamp(a) - getMatchTimestamp(b));

/** The live match can have counted the kicks from the incidents, which the fixture list does not have. */
const keepKnownShootout = (match, known) => {
    const isKnown = known?.homeScore?.penalties != null && known?.awayScore?.penalties != null;
    if (!isKnown || match.homeScore?.penalties != null || !isMatchCompleted(match)) return match;
    return {
        ...match,
        homeScore: { ...match.homeScore, penalties: known.homeScore.penalties },
        awayScore: { ...match.awayScore, penalties: known.awayScore.penalties },
        winnerCode: match.winnerCode ?? known.winnerCode ?? null
    };
};

const mergeCupFixtureMatches = (existingMatches, incomingEvents, seasonStartYear) => {
    const byId = new Map();

    for (const match of asArray(existingMatches)) {
        if (!match?.id || !isDomesticCupMatch(match) || !isMatchInSeason(match, seasonStartYear)) continue;
        byId.set(String(match.id), match);
    }

    for (const match of asArray(incomingEvents)) {
        if (!match?.id || !isDomesticCupMatch(match) || !isMatchInSeason(match, seasonStartYear)) continue;
        byId.set(String(match.id), keepKnownShootout(withDisplayedGoals(match), byId.get(String(match.id))));
    }

    return sortMatchesChronologically(Array.from(byId.values()));
};

const isMatchCompleted = (match) => {
    const status = match?.status || {};
    const statusType = String(status.type || '').toLowerCase();
    const statusDescription = String(status.description || '').toLowerCase();
    const statusCode = Number(status.code);

    return statusType === 'finished'
        || statusType === 'post'
        || statusCode === 100
        || /finished|full time|after extra time|after penalties/.test(statusDescription);
};

const shouldFetchCupResults = (matches, now = Date.now()) => asArray(matches).some((match) => {
    if (isMatchCompleted(match)) return false;
    const startMs = Number(match?.startTimestamp) * 1000;
    return Number.isFinite(startMs) && startMs <= now;
});

const mergeCupFixturesIntoCache = (cache, incomingEvents, {
    seasonStartYear,
    now = Date.now()
} = {}) => {
    const normalizedSeasonStartYear = Number(seasonStartYear);
    if (!Number.isInteger(normalizedSeasonStartYear)) return cache;
    if (normalizedSeasonStartYear < TURKEY_CUP_COVERAGE_START_YEAR) return cache;

    const existingCupFixtures = cache?.cupFixtures && typeof cache.cupFixtures === 'object'
        ? cache.cupFixtures
        : {};
    const existingPayload = existingCupFixtures[normalizedSeasonStartYear] || {};
    const matches = mergeCupFixtureMatches(
        existingPayload.matches,
        incomingEvents,
        normalizedSeasonStartYear
    );

    return {
        ...cache,
        cupFixtures: {
            ...existingCupFixtures,
            [normalizedSeasonStartYear]: {
                source: 'SofaScore',
                seasonStartYear: normalizedSeasonStartYear,
                lastUpdate: now,
                matches
            }
        }
    };
};

module.exports = {
    TURKEY_CUP_UNIQUE_TOURNAMENT_ID,
    TURKEY_CUP_COVERAGE_START_YEAR,
    getSeasonStartYearForTimestamp,
    isTurkeyCupMatch,
    isSuperCupMatch,
    isDomesticCupMatch,
    isMatchCompleted,
    sortMatchesChronologically,
    mergeCupFixtureMatches,
    mergeCupFixturesIntoCache,
    shouldFetchCupResults
};
