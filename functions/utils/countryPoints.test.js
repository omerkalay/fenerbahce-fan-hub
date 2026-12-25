import { describe, expect, it } from 'vitest';
import countryPoints from './countryPoints.js';

const { placeBonus, toCountryPointsMatch, calculateClubPoints, calculateSeason, buildCountryRanking, PUBLISHED_SEASONS } = countryPoints;

const team = (id, score) => ({ id, name: `Takım ${id}`, score });
const match = (home, away, overrides = {}) => ({
    id: `${home.id}-${away.id}-${overrides.stage || 'league-phase'}`,
    stage: 'league-phase', competitionKey: 'champions', qualifying: false, completed: true, country: 'Türkiye', neutral: false,
    home, away, ...overrides
});
const pointsOf = (clubs, id) => clubs.find((club) => club.id === id)?.points;

describe('country points', () => {
    it('gives the place bonus in both steps', () => {
        const champions = { lowStep: 0.25, highStep: 0.25 };
        const conference = { lowStep: 0.125, highStep: 0.25 };
        expect([1, 8, 9, 24, 25].map((place) => placeBonus(place, champions))).toEqual([6, 4.25, 4, 0.25, 0]);
        expect([1, 8, 9, 24, 25].map((place) => placeBonus(place, conference))).toEqual([4, 2.25, 2, 0.125, 0]);
    });

    it('halves qualifying results and counts only the entry bonus while the league phase runs', () => {
        const clubs = calculateClubPoints([
            match(team('1', 2), team('2', 0), { qualifying: true, stage: 'playoff-round' }),
            match(team('1', 1), team('3', 1)),
            match(team('3', null), team('1', null), { completed: false, id: 'next' })
        ]);
        expect(pointsOf(clubs, '1')).toBe(1 + 1 + 6);
        expect(pointsOf(clubs, '2')).toBe(0);
        expect(clubs.find((club) => club.id === '1').played).toBe(2);
    });

    it('adds place and last-sixteen bonuses once, and ignores placeholder ties', () => {
        const league = [match(team('1', 1), team('2', 0), { competitionKey: 'europa' })];
        const clubs = calculateClubPoints([
            ...league,
            match(team('1', null), team('tbd', null), { competitionKey: 'europa', stage: 'round-of-16', completed: false }),
            match(team('1', 0), team('2', 0), { competitionKey: 'europa', stage: 'quarterfinals' })
        ]);
        // Win 2, first place 6, last sixteen 1, draw 1, quarter-final 1.
        expect(pointsOf(clubs, '1')).toBe(11);
        expect(pointsOf(clubs, '2')).toBe(0 + 5.75 + 1 + 1 + 1);
        expect(pointsOf(clubs, 'tbd')).toBeUndefined();
    });

    it('takes the country from home venues, except for clubs playing abroad', () => {
        const shakhtar = { id: '9', name: 'Shakhtar Donetsk', score: 0 };
        const clubs = calculateClubPoints([
            match(team('1', 1), team('2', 0)),
            match(team('2', 1), team('1', 0), { country: 'Monaco', id: 'b' }),
            match(shakhtar, team('1', 0), { country: 'Poland', id: 'c' })
        ]);
        expect(Object.fromEntries(clubs.map((club) => [club.id, club.country]))).toEqual({ 1: 'tur', 2: 'fra', 9: 'ukr' });
    });

    it('cuts the season value after three decimals', () => {
        const clubs = [10, 0, 0].map((points, index) => ({ id: String(index), country: 'tur', points }));
        expect(calculateSeason(clubs)).toEqual({ tur: { value: 3.333, clubs: 3 } });
    });

    it('adds the four earlier seasons and needs all of them', () => {
        const season = { tur: { value: 10.9, clubs: 5 }, ned: { value: 10.458, clubs: 6 } };
        const ranking = buildCountryRanking({ season, seasonStartYear: 2026 });
        expect(ranking.find((row) => row.code === 'tur')).toMatchObject({ total: 56.075, clubs: 5 });
        expect(ranking.find((row) => row.code === 'ned').total).toBe(59.187);
        expect(buildCountryRanking({ season, seasonStartYear: 2027 })).toBeNull();
        expect(buildCountryRanking({ season, seasonStartYear: 2027, storedSeasons: { 2026: PUBLISHED_SEASONS[2025] } })).not.toBeNull();
    });

    it('reads an ESPN event and drops one without two teams', () => {
        const event = {
            id: '5', season: { year: 2026, slug: 'league-phase' }, status: { type: { completed: true } },
            competitions: [{ venue: { address: { country: 'Türkiye' } }, competitors: [
                { homeAway: 'home', score: '3', team: { id: '436', displayName: 'Fenerbahce' } },
                { homeAway: 'away', score: '2', team: { id: '364', displayName: 'Liverpool' } }
            ] }]
        };
        expect(toCountryPointsMatch(event, { competitionKey: 'champions', qualifying: false })).toMatchObject({
            seasonStartYear: 2026, completed: true, country: 'Türkiye', home: { id: '436', score: 3 }, away: { id: '364', score: 2 }
        });
        expect(toCountryPointsMatch({ id: '6', competitions: [{ competitors: [] }] }, {})).toBeNull();
    });
});
