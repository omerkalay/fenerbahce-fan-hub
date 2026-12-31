import { describe, expect, it } from 'vitest';
import { formations } from '../data/formations';
import type { FormationName, PitchPlayers, Player } from '../types';
import { fitFormation } from './fitFormation';

const player = (id: number, role: string): Player => ({ id, name: `Oyuncu ${id}`, role, position: role === 'GK' ? 'G' : 'M' } as Player);
const lineup: PitchPlayers = {
    GK: player(1, 'GK'), LB: player(2, 'LB'), CB1: player(3, 'CB'), CB2: player(4, 'CB'), RB: player(5, 'RB'),
    CDM1: player(6, 'DM'), CDM2: player(7, 'CM'), LAM: player(8, 'LW'), CAM: player(9, 'AM'), RAM: player(10, 'RW'), ST: player(11, 'ST'),
};
const seats = (to: FormationName) => Object.fromEntries(Object.entries(fitFormation(lineup, '4-2-3-1', to)).map(([slot, { id }]) => [slot, id]));

describe('fitFormation', () => {
    it('keeps every player who has the same job and leaves the other places empty', () => {
        expect(seats('4-3-3')).toEqual({ GK: 1, LB: 2, CB1: 3, CB2: 4, RB: 5, CM1: 6, CM3: 7, LW: 8, RW: 10, ST: 11 });
    });

    it('keeps the full backs on their own side and never makes a winger a defender', () => {
        const next = seats('3-5-2');
        expect(next).toMatchObject({ LWB: 2, RWB: 5 });
        expect(Object.values(next)).not.toContain(8);
        expect(Object.values(next)).not.toContain(10);
    });

    it('uses a player where they really play, whatever place they stood in', () => {
        const winger = { CAM: player(12, 'RW') };
        expect(fitFormation(winger, '4-2-3-1', '4-3-3')).toEqual({ RW: winger.CAM });
    });

    it('never seats a player twice', () => {
        (Object.keys(formations) as FormationName[]).forEach((to) => {
            const ids = Object.values(seats(to));
            expect(new Set(ids).size).toBe(ids.length);
        });
    });
});
