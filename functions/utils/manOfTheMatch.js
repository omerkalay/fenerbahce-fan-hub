const { isFenerbahceName } = require('./lineupAutomation');

const MOTM_VOTING_WINDOW_MS = 24 * 60 * 60 * 1000;
const MOTM_ROOT = 'motm';
const MOTM_FEATURED_COUNT = 4;

const normalizeName = (value) => String(value || '').trim();
const normalizeJersey = (value) => {
    const jersey = String(value ?? '').trim();
    return /^\d{1,3}$/.test(jersey) ? jersey : '';
};

const resolveFenerbahceSide = (finalMatch) => {
    const lineups = finalMatch?.lineups || {};
    for (const side of ['home', 'away']) {
        const teamName = lineups[side]?.teamName || finalMatch?.[`${side}Team`]?.name;
        if (isFenerbahceName(teamName)) return side;
    }
    return null;
};

const countEvents = (events, teamId, name) => {
    const tally = { goals: 0, assists: 0, yellowCards: 0, redCards: 0 };
    for (const event of Array.isArray(events) ? events : []) {
        if (!event || (teamId && event.team && String(event.team) !== teamId)) continue;
        const player = normalizeName(event.player);
        if (event.isGoal && !event.isOwnGoal && player === name) tally.goals += 1;
        if (event.isGoal && normalizeName(event.assist) === name) tally.assists += 1;
        if (event.isYellowCard && player === name) tally.yellowCards += 1;
        if (event.isRedCard && player === name) tally.redCards += 1;
    }
    return tally;
};

/**
 * Builds the man-of-the-match ballot from a finished match: the Fenerbahçe
 * players who took the field (starters plus used substitutes), each keyed by
 * shirt number, with their goals, assists and cards from that match.
 */
const selectFeaturedKeys = (candidates) => {
    const rated = candidates.filter((candidate) => Number.isFinite(candidate.rating));
    if (rated.length >= MOTM_FEATURED_COUNT) {
        return [...rated]
            .sort((left, right) => right.rating - left.rating)
            .slice(0, MOTM_FEATURED_COUNT)
            .map((candidate) => candidate.key);
    }

    return candidates
        .map((candidate, order) => ({ candidate, order, score: candidate.goals * 3 + candidate.assists * 2 }))
        .filter(({ score }) => score > 0)
        .sort((left, right) => right.score - left.score || left.order - right.order)
        .slice(0, MOTM_FEATURED_COUNT)
        .map(({ candidate }) => candidate.key);
};

const buildMotmBallot = (finalMatch, { ratings = new Map() } = {}) => {
    if (!finalMatch || finalMatch.matchState !== 'post' || finalMatch.matchId == null) return null;

    const side = resolveFenerbahceSide(finalMatch);
    const lineup = side ? finalMatch.lineups?.[side] : null;
    if (!lineup || !Array.isArray(lineup.starters) || lineup.starters.length === 0) return null;

    const bench = Array.isArray(lineup.bench) ? lineup.bench : [];
    const usedSubstitutes = new Set(
        (Array.isArray(lineup.substitutions) ? lineup.substitutions : [])
            .map((substitution) => normalizeName(substitution?.playerIn))
            .filter(Boolean)
    );
    const players = [
        ...lineup.starters,
        ...bench.filter((player) => usedSubstitutes.has(normalizeName(player?.name)))
    ];

    const teamId = String(finalMatch[`${side}Team`]?.id || lineup.teamId || '');
    const candidates = [];
    const seen = new Set();
    for (const player of players) {
        const name = normalizeName(player?.name);
        const jersey = normalizeJersey(player?.jersey);
        if (!name || !jersey || seen.has(jersey)) continue;
        seen.add(jersey);
        const rating = Number(ratings.get(jersey));
        candidates.push({
            key: jersey,
            name,
            jersey,
            ...countEvents(finalMatch.events, teamId, name),
            ...(Number.isFinite(rating) && rating > 0 ? { rating: Math.round(rating * 10) / 10 } : {})
        });
    }
    if (candidates.length === 0) return null;

    const opponentSide = side === 'home' ? 'away' : 'home';
    const kickoffMs = Number(finalMatch.startTimestamp) * 1000;
    const finalizedAt = Number(finalMatch.finalizedAt) || Date.now();
    const opensAt = finalizedAt;
    const closesAt = (Number.isFinite(kickoffMs) && kickoffMs > 0 ? kickoffMs : finalizedAt) + MOTM_VOTING_WINDOW_MS;

    return {
        matchId: String(finalMatch.matchId),
        opponentName: normalizeName(finalMatch[`${opponentSide}Team`]?.name) || 'Rakip',
        fenerbahceIsHome: side === 'home',
        score: {
            fenerbahce: String(finalMatch[`${side}Team`]?.score ?? ''),
            opponent: String(finalMatch[`${opponentSide}Team`]?.score ?? '')
        },
        kickoffAt: Number.isFinite(kickoffMs) ? kickoffMs : null,
        opensAt,
        closesAt,
        candidates,
        featuredKeys: selectFeaturedKeys(candidates),
        featuredBy: candidates.filter((candidate) => Number.isFinite(candidate.rating)).length >= MOTM_FEATURED_COUNT
            ? 'rating'
            : 'contributions'
    };
};

const getSeasonStartYearForMs = (timestampMs) => {
    const date = new Date(Number(timestampMs));
    if (!Number.isFinite(date.getTime())) return null;
    return date.getUTCMonth() >= 6 ? date.getUTCFullYear() : date.getUTCFullYear() - 1;
};

const toAwardKey = (name) => normalizeName(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Picks the most-voted candidate. Ties go to the higher rating, then to the
 * earlier lineup position. No votes means no winner.
 */
const selectMotmWinner = (ballot, votes = {}) => {
    const candidates = Array.isArray(ballot?.candidates) ? ballot.candidates : [];
    let winner = null;
    candidates.forEach((candidate, order) => {
        const count = Number(votes?.[candidate.key]) || 0;
        if (count <= 0) return;
        const rating = Number.isFinite(Number(candidate.rating)) ? Number(candidate.rating) : -1;
        if (
            !winner
            || count > winner.count
            || (count === winner.count && rating > winner.rating)
        ) {
            winner = { candidate, count, rating, order };
        }
    });
    if (!winner) return null;
    const totalVotes = Object.values(votes || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
    return { candidate: winner.candidate, votes: winner.count, totalVotes };
};

const isMotmOpen = (ballot, now = Date.now()) => Boolean(
    ballot
    && Number(ballot.opensAt) <= now
    && now < Number(ballot.closesAt)
);

module.exports = {
    countEvents,
    getSeasonStartYearForMs,
    selectMotmWinner,
    toAwardKey,
    MOTM_FEATURED_COUNT,
    MOTM_ROOT,
    resolveFenerbahceSide,
    MOTM_VOTING_WINDOW_MS,
    buildMotmBallot,
    isMotmOpen
};
