const { db } = require('../config');
const { fetchEspnJson } = require('./opponentAnalysis');
const { loadResults, FIRST_SEASON } = require('./pastMeetings');

const STREAKS_PATH = 'cache/streaks';
const MIN_LENGTH = 3;
const MAX_STREAKS = 4;

const isLeague = (match) => match.league === 'tur.1';
// The order decides between streaks of the same length.
const KINDS = [
    { key: 'wins', holds: (match) => match.fenerbahceScore > match.opponentScore },
    { key: 'unbeaten', holds: (match) => match.fenerbahceScore >= match.opponentScore },
    { key: 'cleanSheets', holds: (match) => match.opponentScore === 0 },
    // Goals come in most matches, so this kind would otherwise fill the list.
    { key: 'scoring', holds: (match) => match.fenerbahceScore > 0, limit: 1 }
];
const SCOPES = [
    { key: 'all', includes: () => true },
    { key: 'league', includes: isLeague },
    { key: 'leagueHome', includes: (match) => isLeague(match) && match.isHome },
    { key: 'leagueAway', includes: (match) => isLeague(match) && !match.isHome },
    { key: 'europe', includes: (match) => !isLeague(match) },
    { key: 'europeHome', includes: (match) => !isLeague(match) && match.isHome },
    { key: 'europeAway', includes: (match) => !isLeague(match) && !match.isHome }
];

/** The running streak at the end of the list and the longest one in it. */
const findStreak = (matches, holds) => {
    let current = [];
    let best = [];
    for (const match of matches) {
        current = holds(match) ? [...current, match] : [];
        if (current.length >= best.length) best = current;
    }
    return { current, best };
};

const yearOf = (match) => new Date(match.date).getUTCFullYear();

/** The longest running streaks, each next to the longest one in the results. */
const buildStreaks = (results) => {
    const played = [...results].sort((left, right) => new Date(left.date).getTime() - new Date(right.date).getTime());
    const running = KINDS.flatMap((kind, kindOrder) => SCOPES.map((scope) => ({
        kind,
        kindOrder,
        scope: scope.key,
        ...findStreak(played.filter(scope.includes), kind.holds)
    })))
        .filter(({ current }) => current.length >= MIN_LENGTH)
        .sort((left, right) => right.current.length - left.current.length
            || left.kindOrder - right.kindOrder
            || left.best.length - right.best.length);

    const picked = [];
    for (const streak of running) {
        if (picked.length === MAX_STREAKS) break;
        // Every win is also unbeaten: the same matches are listed once.
        const isRepeated = picked.some(({ current }) => current.length === streak.current.length
            && current.every((match, index) => match.id === streak.current[index].id));
        const isFull = picked.filter(({ kind }) => kind === streak.kind).length >= (streak.kind.limit ?? MAX_STREAKS);
        if (!isRepeated && !isFull) picked.push(streak);
    }
    return picked.map(({ kind, scope, current, best }) => ({
        kind: kind.key,
        scope,
        best: { length: best.length, fromYear: yearOf(best[0]), toYear: yearOf(best[best.length - 1]) },
        matches: [...current].reverse()
    }));
};

const refreshStreaks = async ({ seasonStartYear, database = db, fetchJson = fetchEspnJson, now = Date.now() }) => {
    const results = await loadResults({ currentSeason: seasonStartYear, database, fetchJson });
    const streaks = buildStreaks(results);
    await database.ref(STREAKS_PATH).set({ sinceYear: FIRST_SEASON, updatedAt: now, streaks });
    return streaks;
};

module.exports = { STREAKS_PATH, buildStreaks, refreshStreaks };
