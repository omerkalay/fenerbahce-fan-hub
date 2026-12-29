import { expect, it } from 'vitest';
import { rankLeaguePlaces } from './leaguePlaces';
import type { LeagueTeamTotals } from '../types';

const team = (values: Partial<LeagueTeamTotals>): LeagueTeamTotals => ({
    matches: 4, goals: 5, conceded: 5, shots: 40, shotsOnTarget: 10, shotsAgainst: 40, possession: 200, corners: 20, passes: 1000, accuratePasses: 800, ...values
});

it('puts our best place first, shares equal places and counts fewer goals against as better', () => {
    const places = rankLeaguePlaces({ 436: team({ goals: 9, conceded: 6, possession: 230.2 }), 997: team({ goals: 11, conceded: 2 }), 789: team({ conceded: 9 }) });
    const of = (id: string) => places.find((place) => place.id === id)!;

    expect(places.map(({ place }) => place)).toEqual([1, 1, 1, 1, 1, 1, 2, 2]);
    expect(of('possession').clubs[0]).toEqual({ teamId: '436', place: 1, text: '%57,6' });
    expect(of('shots').clubs.map(({ place }) => place)).toEqual([1, 1, 1]);
    expect(of('goals').clubs.map(({ teamId, text }) => `${teamId}:${text}`)).toEqual(['997:11', '436:9', '789:5']);
    expect(of('conceded').clubs.map(({ teamId }) => teamId)).toEqual(['997', '436', '789']);
});

it('says nothing in the first weeks', () => {
    expect(rankLeaguePlaces({ 436: team({ matches: 2 }) })).toEqual([]);
    expect(rankLeaguePlaces()).toEqual([]);
});
