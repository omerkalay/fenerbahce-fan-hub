/**
 * UEFA club points ("kulüp puanı"). They differ from the country points in three
 * ways: qualifying and knockout play-off matches bring nothing, a club that goes
 * out in Conference League qualifying gets a fixed amount, and the Europa and
 * Conference League phases have a minimum.
 */
const { calculateClubPoints, findClubCountries } = require('./countryPoints');
const CLUB_SEASONS = require('../constants/clubPointSeasons');

const SEASON_COUNT = 5;
const COUNTRY_SHARE = 0.2;
const NEIGHBOURS = 3;
const FENERBAHCE_ID = '436';
const MINIMUMS = { champions: 0, europa: 3, conference: 2.5 };
const QUALIFYING_EXIT = { 'first-round': 1, 'second-round': 1.5, 'third-round': 2, 'playoff-round': 2.5 };

const roundPoints = (value) => Math.round(value * 1000) / 1000;
const teamsOf = (match) => [match.home, match.away];

/** This season's points of every club that played, by ESPN id. */
const calculateClubSeason = (matches) => {
    const countries = findClubCountries(matches);
    const points = new Map(calculateClubPoints(
        matches.filter((match) => !match.qualifying && match.stage !== 'knockout-round-playoffs')
    ).map((club) => [club.id, club.points]));

    const inLeaguePhase = new Set();
    for (const [competitionKey, minimum] of Object.entries(MINIMUMS)) {
        const phase = matches.filter((match) => (
            match.competitionKey === competitionKey && !match.qualifying && match.stage === 'league-phase'
        ));
        const over = phase.every((match) => match.completed);
        for (const { id } of phase.flatMap(teamsOf)) {
            inLeaguePhase.add(id);
            // UEFA fills up to the minimum only once the phase is over.
            points.set(id, Math.max(points.get(id) || 0, over ? minimum : 0));
        }
    }
    for (const match of matches) {
        if (!match.qualifying || !match.completed) continue;
        const exit = match.competitionKey === 'conference' ? QUALIFYING_EXIT[match.stage] || 0 : 0;
        for (const { id } of teamsOf(match)) {
            if (!inLeaguePhase.has(id)) points.set(id, Math.max(points.get(id) || 0, exit));
        }
    }

    const names = new Map(matches.flatMap(teamsOf).map(({ id, name }) => [id, name]));
    return Object.fromEntries([...points].map(([id, value]) => [
        id, { name: names.get(id), country: countries.get(id) || null, points: roundPoints(value) }
    ]));
};

/** The five-season ranking. Null when an earlier season is missing, since every total would be wrong. */
const buildClubRanking = ({ season, seasonStartYear, storedSeasons = {}, countryTotals = {} }) => {
    const earlier = Array.from({ length: SEASON_COUNT - 1 }, (_, index) => seasonStartYear - 1 - index)
        .map((year) => CLUB_SEASONS[year] || storedSeasons?.[year]);
    if (earlier.some((clubs) => !clubs)) return null;
    // Newest first: UEFA parts equal totals by the latest season that differs.
    const seasons = [season, ...earlier];
    const ids = new Set(seasons.flatMap((clubs) => Object.keys(clubs)));
    return [...ids]
        .map((id) => {
            const club = seasons.find((clubs) => clubs[id])[id];
            const bySeason = seasons.map((clubs) => Number(clubs[id]?.points) || 0);
            const own = bySeason.reduce((sum, value) => sum + value, 0);
            const total = Math.max(own, (countryTotals[club.country] || 0) * COUNTRY_SHARE);
            return { id, name: club.name, country: club.country, season: bySeason[0], total: roundPoints(total), bySeason };
        })
        .sort((left, right) => {
            if (left.total !== right.total) return right.total - left.total;
            const index = left.bySeason.findIndex((value, position) => value !== right.bySeason[position]);
            return index < 0 ? 0 : right.bySeason[index] - left.bySeason[index];
        })
        .map(({ bySeason: _bySeason, ...club }, index) => ({ ...club, rank: index + 1 }));
};

/** What the screen shows: Fenerbahçe with its neighbours, and the other Turkish clubs of this season's cups. */
const pickShownClubs = (ranking, season) => {
    const index = (ranking || []).findIndex(({ id }) => id === FENERBAHCE_ID);
    if (index < 0) return null;
    const start = Math.max(0, Math.min(index - NEIGHBOURS, ranking.length - NEIGHBOURS * 2 - 1));
    const strip = ({ id, name, rank, season, total }) => ({ id, name, rank, season, total });
    return {
        around: ranking.slice(start, start + NEIGHBOURS * 2 + 1).map(strip),
        turkish: ranking.filter(({ id, country }) => country === 'tur' && id !== FENERBAHCE_ID && id in season).map(strip)
    };
};

module.exports = { calculateClubSeason, buildClubRanking, pickShownClubs };
