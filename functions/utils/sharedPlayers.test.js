import { describe, expect, it } from 'vitest';
import sharedPlayers from './sharedPlayers.js';

const { clubKey, formatYears, parseClubPlayers, findSharedPlayers } = sharedPlayers;
const FB = 'Q6601875';
const row = (player, club, start, end, known = 1) => ({
    player: { value: `http://www.wikidata.org/entity/${player}` }, name: { value: player }, known: { value: String(known) },
    club: { value: `http://www.wikidata.org/entity/${club}` }, clubTr: { value: club === FB ? 'Fenerbahçe' : 'Gençlerbirliği SK' },
    ...(start && { start: { value: `${start}-01-01T00:00:00Z` } }), ...(end && { end: { value: `${end}-01-01T00:00:00Z` } })
});

describe('shared players', () => {
    it('matches ESPN and Wikidata club names', () => {
        expect(clubKey('Genclerbirligi')).toBe(clubKey('Gençlerbirliği SK'));
        expect(clubKey('Istanbul Basaksehir')).toBe(clubKey('İstanbul Başakşehir FK'));
        expect(clubKey('Erzurum BB')).toBe(clubKey('Erzurumspor FK'));
        expect(clubKey('Olympiacos')).toBe(clubKey('Olympiacos F.C.'));
        expect(clubKey('Gaziantep FK')).not.toBe(clubKey('Gaziantepspor'));
    });

    it('joins touching years and marks an unknown end', () => {
        expect(formatYears([[2013, 2015], [2008, 2012], [2012, 2013]], false)).toBe('2008-2015');
        expect(formatYears([[2007, 2007]], false)).toBe('2007');
        expect(formatYears([[2019, 2020], [2026, 0]], true)).toBe('2019-2020, 2026-');
        expect(formatYears([[2016, 0]], false)).toBe('2016-?');
    });

    it('lists the best known first and hides a short list', () => {
        const bindings = ['A', 'B', 'C'].flatMap((name, index) => [
            row(name, FB, 2004, 2006, index), row(name, 'Q1', 2018, 2019, index)
        ]);
        const players = parseClubPlayers([...bindings, row('D', FB, 2000, 2001), row('E', FB), row('E', 'Q1', 2000)], FB);
        expect(players.map((player) => player.name)).toEqual(['A', 'B', 'C']);
        expect(findSharedPlayers({ players, opponentName: 'Genclerbirligi' })).toEqual(['C', 'B', 'A'].map((name) => (
            { name, fenerbahceYears: '2004-2006', opponentYears: '2018-2019' }
        )));
        expect(findSharedPlayers({ players: players.slice(1), opponentName: 'Genclerbirligi' })).toEqual([]);
        expect(findSharedPlayers({ players, opponentName: 'Konyaspor' })).toEqual([]);
    });
});
