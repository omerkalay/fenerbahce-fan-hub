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

    describe('players at one of the clubs today', () => {
        const NOW = Date.UTC(2026, 11, 28);
        const past = (name, known, start = 2015) => ({ name, known, fenerbahce: [[start, start + 2]], clubs: [{ names: ['Konyaspor'], spells: [[start + 3, 0]] }] });
        const find = (options) => findSharedPlayers({ opponentName: 'Konyaspor', now: NOW, ...options });

        it('come first, whichever club it is', () => {
            const list = find({
                players: [past('Famous Legend', 90), past('Our Player', 5), past('Their Player', 9)],
                squad: [{ name: 'Our Player' }], opponentSquad: [{ name: 'Their Player' }]
            });
            expect(list.map(({ name, playsFor }) => [name, playsFor])).toEqual([['Their Player', 'opponent'], ['Our Player', 'fenerbahce'], ['Famous Legend', undefined]]);
            expect(list.map(({ opponentYears }) => opponentYears)).toEqual(['2018-', '2018-?', '2018-?']);
        });

        it('are enough for a short list, and a recent transfer is added', () => {
            const bothShirts = [{ name: 'Deniz Turuc', playsFor: 'opponent' }];
            expect(find({ players: [], bothShirts })).toEqual([
                { name: 'Deniz Turuc', fenerbahceYears: '', opponentYears: '', playsFor: 'opponent' }
            ]);
            expect(find({ players: [past('Deniz Türüç', 3)], opponentSquad: bothShirts, bothShirts })).toHaveLength(1);
        });

        it('keep the known years when Wikidata has not heard of the transfer', () => {
            const players = [{ ...past('Salih Uçan', 3), clubs: [] }, { ...past('Our Player', 2), clubs: [] }];
            const squad = [{ name: 'Our Player' }];
            const opponentSquad = [{ name: 'Salih Ucan' }];
            expect(find({ players, squad, opponentSquad })).toEqual([
                { name: 'Salih Uçan', fenerbahceYears: '2015-2017', opponentYears: '', playsFor: 'opponent' }
            ]);
            expect(find({ players, squad, opponentSquad, bothShirts: [{ name: 'Our Player', playsFor: 'fenerbahce' }] })).toHaveLength(2);
        });

        it('are not mixed up with a namesake from decades ago', () => {
            expect(find({ players: [past('Ali Demir', 3, 1975)], opponentSquad: [{ name: 'Ali Demir' }] })).toEqual([]);
        });
    });
});
