import { describe, expect, it } from 'vitest';
import clubPoints from './clubPoints.js';

const { calculateClubSeason, buildClubRanking, pickShownClubs } = clubPoints;

const team = (id, score) => ({ id, name: `Takım ${id}`, score });
const match = (home, away, overrides = {}) => ({
    id: `${home.id}-${away.id}-${overrides.stage || 'league-phase'}`,
    stage: 'league-phase', competitionKey: 'champions', qualifying: false, completed: true, country: 'Türkiye', neutral: false,
    home, away, ...overrides
});

describe('club points', () => {
    it('leaves out qualifying and knockout play-off results', () => {
        const season = calculateClubSeason([
            match(team('1', 2), team('2', 0), { qualifying: true, stage: 'playoff-round' }),
            match(team('1', 1), team('3', 1)),
            match(team('3', null), team('1', null), { completed: false, id: 'next' }),
            match(team('1', 4), team('3', 0), { stage: 'knockout-round-playoffs' })
        ]);
        expect(season['1']).toEqual({ name: 'Takım 1', country: 'tur', points: 1 + 6 });
        expect(season['2'].points).toBe(0);
    });

    it('gives a fixed amount for going out in Conference League qualifying, by the last round', () => {
        const qualifying = { competitionKey: 'conference', qualifying: true };
        const season = calculateClubSeason([
            match(team('1', 2), team('2', 0), { ...qualifying, stage: 'second-round' }),
            match(team('1', 0), team('3', 1), { ...qualifying, stage: 'third-round' })
        ]);
        expect([season['1'].points, season['2'].points]).toEqual([2, 1.5]);
    });

    it('fills up to the minimum only after the league phase', () => {
        const europa = { competitionKey: 'europa' };
        const lost = Array.from({ length: 25 }, (_, index) => match(team(`w${index}`, 1), team('last', 0), { ...europa, id: `m${index}` }));
        expect(calculateClubSeason([...lost, match(team('w0', null), team('last', null), { ...europa, id: 'next', completed: false })]).last.points).toBe(0);
        expect(calculateClubSeason(lost).last.points).toBe(3);
    });

    it('adds five seasons, lifts weak clubs to a fifth of their country and needs every season', () => {
        const season = { 436: { name: 'Fenerbahce', country: 'tur', points: 13 }, 1: { name: 'Yeni', country: 'tur', points: 0 } };
        const ranking = buildClubRanking({ season, seasonStartYear: 2026, countryTotals: { tur: 56.075 } });
        expect(ranking.find(({ id }) => id === '436')).toMatchObject({ season: 13, total: 65.75 });
        expect(ranking.find(({ id }) => id === '1').total).toBe(11.215);
        expect(ranking.map(({ rank }) => rank)).toEqual(ranking.map((_, index) => index + 1));
        expect(buildClubRanking({ season, seasonStartYear: 2027 })).toBeNull();

        const shown = pickShownClubs(ranking, season);
        expect(shown.around).toHaveLength(7);
        expect(shown.around[3].id).toBe('436');
        expect(shown.turkish.map(({ id }) => id)).toEqual(['1']);
    });
});
