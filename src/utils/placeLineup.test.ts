import { describe, expect, it } from 'vitest';
import { placeLineup } from './placeLineup';
import { matchesPlayerSearch } from './playerIdentity';
import type { LineupPlayer, Player, TeamLineup } from '../types';

// Fenerbahçe - Eyüpspor, 20 September 2026, as ESPN sends it.
const STARTERS: Array<[string, string, number]> = [
    ['Ederson', 'G', 1], ['Nathan Aké', 'CD-L', 6], ['Milan Skriniar', 'CD-R', 5], ['Archie Brown', 'LB', 3],
    ['Nélson Semedo', 'RB', 2], ['Irfan Can Kahveci', 'AM', 10], ['Matteo Guendouzi', 'LM', 4], ["N'Golo Kanté", 'RM', 8],
    ['Vedat Muriqi', 'F', 9], ['Kerem Aktürkoglu', 'AM-L', 11], ['Mason Greenwood', 'AM-R', 7]
];
const SQUAD_NAMES = ['Ederson', 'Nathan Aké', 'Milan Škriniar', 'Archie Brown', 'Nélson Semedo', 'İrfan Can Kahveci',
    'Mattéo Guendouzi', "N'Golo Kanté", 'Vedat Muriqi', 'Kerem Aktürkoğlu', 'Mason Greenwood'];
const squad = SQUAD_NAMES.map((name, index) => ({ id: index + 1, name, position: 'M', number: index + 1 })) as Player[];
const lineupOf = (formation: string, starters = STARTERS) => ({
    formation,
    starters: starters.map(([name, positionCode, formationPlace], order) => ({ name, positionCode, formationPlace, order, position: '' }) as unknown as LineupPlayer),
    bench: [],
    substitutions: []
}) as unknown as TeamLineup;

describe('placeLineup', () => {
    it('puts everyone where the match showed them', () => {
        const placed = placeLineup(lineupOf('4-2-3-1'), squad)!;
        expect(placed.formation).toBe('4-2-3-1');
        expect(placed.missing).toEqual([]);
        expect(Object.fromEntries(Object.entries(placed.players).map(([slot, player]) => [slot, player.name]))).toEqual({
            GK: 'Ederson', LB: 'Archie Brown', CB1: 'Nathan Aké', CB2: 'Milan Škriniar', RB: 'Nélson Semedo',
            CDM1: 'Mattéo Guendouzi', CDM2: "N'Golo Kanté", LAM: 'Kerem Aktürkoğlu', CAM: 'İrfan Can Kahveci',
            RAM: 'Mason Greenwood', ST: 'Vedat Muriqi'
        });
    });

    it('uses the closest formation when Kadro Kur does not have the one played', () => {
        for (const formation of ['4-4-1-1', '3-4-1-2', '3-4-2-1', '4-3-2-1', '5-4-1']) {
            const placed = placeLineup(lineupOf(formation), squad)!;
            expect(Object.keys(placed.players)).toHaveLength(11);
            expect(placed.players.GK.name).toBe('Ederson');
        }
        expect(placeLineup(lineupOf('3-4-1-2'), squad)!.formation).toBe('3-5-2');
    });

    it('leaves the place of a player who left the squad empty', () => {
        const placed = placeLineup(lineupOf('4-2-3-1'), squad.filter(({ name }) => name !== 'Vedat Muriqi'))!;
        expect(placed.players.ST).toBeUndefined();
        expect(placed.missing).toEqual(['Vedat Muriqi']);
    });

    it('refuses an incomplete lineup', () => {
        expect(placeLineup(lineupOf('4-2-3-1', STARTERS.slice(0, 9)), squad)).toBeNull();
    });
});

describe('matchesPlayerSearch', () => {
    it.each(['skriniar', 'ŠKRINIAR', 'milan š', '37'])('finds Milan Škriniar with "%s"', (search) => {
        expect(matchesPlayerSearch({ name: 'Milan Škriniar', number: 37 }, search)).toBe(true);
    });
    it('ignores Turkish dots and rejects others', () => {
        expect(matchesPlayerSearch({ name: 'İsmail Yüksek', number: 5 }, 'ismail')).toBe(true);
        expect(matchesPlayerSearch({ name: 'İsmail Yüksek', number: 5 }, 'ISMAIL yuk')).toBe(true);
        expect(matchesPlayerSearch({ name: 'İsmail Yüksek', number: 5 }, "'")).toBe(false);
        expect(matchesPlayerSearch({ name: 'İsmail Yüksek', number: 5 }, 'kante')).toBe(false);
    });
});
