const { db } = require('../config');
const { fetchEspnJson } = require('./opponentAnalysis');
const { UEFA_COMPETITIONS } = require('../utils/uefaJourney');
const {
    toCountryPointsMatch,
    calculateClubPoints,
    calculateSeason,
    buildCountryRanking
} = require('../utils/countryPoints');
const { calculateClubSeason, buildClubRanking, pickShownClubs } = require('../utils/clubPoints');

const COUNTRY_POINTS_PATH = 'cache/countryPoints';
// Finished seasons stay here, because next season's five-year totals need them.
const COUNTRY_SEASONS_PATH = 'countryPointSeasons';
const CLUB_SEASONS_PATH = 'clubPointSeasons';
const RANKING_SIZE = 20;

/** One scoreboard at a time: each answer is about 2 MB and only a few fields are kept. */
const fetchSeasonMatches = async (seasonStartYear, fetchImpl) => {
    const matches = new Map();
    for (const competition of UEFA_COMPETITIONS) {
        for (const [slug, qualifying] of [[competition.qualifierSlug, true], [competition.mainSlug, false]]) {
            for (const year of [seasonStartYear, seasonStartYear + 1]) {
                const scoreboard = await fetchEspnJson(`${slug}/scoreboard?dates=${year}&limit=1000`, fetchImpl);
                for (const event of Array.isArray(scoreboard?.events) ? scoreboard.events : []) {
                    const match = toCountryPointsMatch(event, { competitionKey: competition.key, qualifying });
                    if (match?.seasonStartYear === seasonStartYear) matches.set(match.id, match);
                }
            }
        }
    }
    return [...matches.values()];
};

/** Caches the UEFA country ranking. A failed or incomplete answer keeps the last one, since a missing cup would lower every country. */
const refreshCountryPoints = async ({ seasonStartYear, database = db, fetchImpl, now = Date.now() }) => {
    const matches = await fetchSeasonMatches(seasonStartYear, fetchImpl);
    const playedCount = matches.filter((match) => match.completed).length;
    if (playedCount === 0) return null;
    const stored = (await database.ref(COUNTRY_POINTS_PATH).once('value')).val();
    if (stored?.seasonStartYear === seasonStartYear && playedCount < Number(stored.playedCount || 0)) {
        throw new Error(`ESPN lists ${playedCount} played matches, ${stored.playedCount} were counted before`);
    }

    const clubs = calculateClubPoints(matches);
    const season = calculateSeason(clubs);
    const storedSeasons = (await database.ref(COUNTRY_SEASONS_PATH).once('value')).val() || {};
    const ranking = buildCountryRanking({ season, seasonStartYear, storedSeasons });
    await database.ref(`${COUNTRY_SEASONS_PATH}/${seasonStartYear}`).set(
        Object.fromEntries(Object.entries(season).map(([code, { value }]) => [code, value]))
    );
    const clubSeason = calculateClubSeason(matches);
    const storedClubSeasons = (await database.ref(CLUB_SEASONS_PATH).once('value')).val() || {};
    await database.ref(`${CLUB_SEASONS_PATH}/${seasonStartYear}`).set(clubSeason);
    if (!ranking) return null;

    const clubRanking = pickShownClubs(buildClubRanking({
        season: clubSeason,
        seasonStartYear,
        storedSeasons: storedClubSeasons,
        countryTotals: Object.fromEntries(ranking.map(({ code, total }) => [code, total]))
    }), clubSeason);

    const turkey = ranking.findIndex((row) => row.code === 'tur');
    const payload = {
        seasonStartYear,
        updatedAt: now,
        playedCount,
        ranking: ranking.slice(0, Math.max(RANKING_SIZE, turkey + 4)),
        clubs: clubs
            .filter((club) => club.country === 'tur')
            .map(({ id, name, points, played }) => ({ id, name, points, played }))
            .sort((left, right) => right.points - left.points),
        clubRanking
    };
    await database.ref(COUNTRY_POINTS_PATH).set(payload);
    return payload;
};

module.exports = { COUNTRY_POINTS_PATH, COUNTRY_SEASONS_PATH, CLUB_SEASONS_PATH, refreshCountryPoints };
