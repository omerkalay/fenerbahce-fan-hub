import { describe, expect, it } from 'vitest';
import { buildClubPlayer, listSharedCompetitions, type EspnPlayerOverview } from './clubPlayer';

const split = (displayName: string, leagueSlug: string, stats: string[]) => ({ displayName, leagueSlug, stats });
const match = (id: string, gameDate: string, opponentId: string, extra = {}) => ({
    id, gameDate, leagueName: 'UEFA Champions League', homeTeamId: opponentId, awayTeamId: '102',
    homeTeamScore: '1', awayTeamScore: '3', gameResult: 'W', opponent: { id: opponentId, displayName: 'Osasuna' }, ...extra
});

const overview: EspnPlayerOverview = {
    statistics: {
        names: ['starts', 'totalGoals', 'goalAssists'],
        splits: [
            split('2026-27 UEFA Nations League', 'uefa.nations', ['5', '4', '0']),
            split('2026-27 Champions League', 'uefa.champions', ['3', '3', '2']),
            split('2026-27 Champions League Qualifying', 'uefa.champions_qual', ['1', '1', '0']),
            split('2026-27 Copa del Rey', 'esp.copa_del_rey', ['1', '1', '0']),
            split('2026-27 LALIGA', 'esp.1', ['11', '8', '1']),
            split('2025-26 LALIGA', 'esp.1', ['30', '20', '9'])
        ]
    },
    gameLog: {
        statistics: [{ names: ['appearances', 'totalGoals'], events: [{ eventId: 'a', stats: ['Sub', '0'] }, { eventId: 'b', stats: ['Started', '2'] }, { eventId: 'gone', stats: [] }] }],
        events: { a: match('a', '2026-12-08T17:45:00Z', '97'), b: match('b', '2026-12-19T17:30:00Z', '97') }
    }
};
const build = (extra = {}) => buildClubPlayer({ id: '1', seasonStartYear: 2026, overview, logs: [], bio: null, athlete: null, ...extra });

describe('buildClubPlayer', () => {
    it('adds up this season in the league and in Europe, without cups and national teams', () => {
        const player = build();
        expect(player.league).toMatchObject({ starts: 11, goals: 8, assists: 1, saves: 0 });
        expect(player.europe).toMatchObject({ starts: 4, goals: 4, assists: 2 });
    });

    it('lists the last matches newest first', () => {
        const { lastMatches } = build();
        expect(lastMatches.map(({ id }) => id)).toEqual(['b', 'a']);
        expect(lastMatches[0]).toMatchObject({ score: '1-3', isHome: false, started: true, goals: 2, competition: 'Şampiyonlar Ligi' });
        expect(lastMatches[1].started).toBe(false);
    });

    it('names foreign competitions as fans do', () => {
        const nameOf = (leagueName: string) => build({ overview: { gameLog: {
            statistics: [{ names: [], events: [{ eventId: 'a', stats: [] }] }], events: { a: match('a', '2026-12-08T17:45:00Z', '97', { leagueName }) }
        } } }).lastMatches[0].competition;
        expect(['Spanish LALIGA', 'Italian Serie A', 'UEFA Nations League', 'Turkish Super Lig', 'Africa Cup of Nations Qualifying', 'UEFA European Under-21 Championship Qualifying'].map(nameOf))
            .toEqual(['La Liga', 'Serie A', 'Uluslar Ligi', 'Süper Lig', 'Afrika Uluslar Kupası elemeleri', 'U21 Avrupa Şampiyonası elemeleri']);
    });

    it('names national teams in Turkish and leaves clubs alone', () => {
        const nameOf = (displayName: string) => build({ overview: { gameLog: {
            statistics: [{ names: [], events: [{ eventId: 'a', stats: [] }] }], events: { a: match('a', '2026-11-15T17:45:00Z', '9', { opponent: { id: '9', displayName } }) }
        } } }).lastMatches[0].opponent.name;
        expect(['Latvia', 'Czechia U21', 'Ivory Coast', 'Rangers', 'Schalke 04'].map(nameOf))
            .toEqual(['Letonya', 'Çekya U21', 'Fildişi Sahili', 'Rangers', 'Schalke 04']);
    });

    it('finds the matches against Fenerbahçe in the logs of shared competitions', () => {
        expect(listSharedCompetitions(overview, 2026)).toEqual(['uefa.champions', 'uefa.champions_qual']);
        const log = {
            names: ['totalGoals', 'yellowCards'],
            events: { a: match('a', '2026-11-01T17:00:00Z', '97'), f: match('f', '2026-10-01T17:00:00Z', '436'), next: match('next', '2027-01-20T17:00:00Z', '436', { homeTeamScore: undefined }) },
            seasonTypes: [{ categories: [{ events: [{ eventId: 'f', stats: ['1', '1'] }] }] }]
        };
        const { againstUs } = build({ logs: [log, log, null] });
        expect(againstUs).toHaveLength(1);
        expect(againstUs[0]).toMatchObject({ id: 'f', goals: 1, yellowCards: 1, started: null });
    });

    it('keeps only former clubs, not the present one, national or second teams', () => {
        const club = (id: string, slug: string, displayName: string, seasons: string) => ({ id, slug, displayName, seasons });
        const { formerClubs } = build({ bio: { teamHistory: [
            club('102', 'esp.villarreal', 'Villarreal', '2025-CURRENT'), club('167', 'fra.lyon', 'Lyon', '2024-2025'),
            club('584', 'geo', 'Georgia', '2021-2024'), club('18272', 'fifa.kosovo', 'Kosovo', '2016-2025'), club('5', 'fra.lyon_b', 'Lyon B', '2020-2021'), club('6', 'amedsfk', 'Amedspor', '2019-2020')
        ] } });
        expect(formerClubs.map(({ name }) => name)).toEqual(['Lyon', 'Amedspor']);
    });

    it('has no numbers for a player without a match this season', () => {
        expect(build({ overview: null })).toMatchObject({ league: null, europe: null, lastMatches: [], againstUs: [] });
    });
});
