import { expect, it } from 'vitest';
import type { Player } from '../types';
import { canTalkToOthers, formatContractEnd, listContracts } from './contracts';

const player = (id: number, contractUntil: number | null, extra: Partial<Player> = {}): Player => ({ id, name: `Oyuncu ${id}`, position: 'M', contractUntil, ...extra });
const now = Date.UTC(2026, 11, 30);

it('lists current players by the end of their contract', () => {
    const { players, ending } = listContracts([
        player(1, Date.UTC(2029, 5, 30)), player(2, Date.UTC(2027, 5, 30), { marketValue: 1 }), player(3, Date.UTC(2027, 5, 30), { marketValue: 5 }),
        player(4, null), player(5, Date.UTC(2026, 5, 30)), player(6, Date.UTC(2027, 5, 30), { former: true })
    ], 2026, now);
    expect(players.map(({ id }) => id)).toEqual([3, 2, 1]);
    expect(ending.map(({ id }) => id)).toEqual([3, 2]);
});

it('names the month and opens talks on 1 January, Turkey time', () => {
    expect(formatContractEnd(Date.UTC(2027, 5, 30))).toBe('Haziran 2027');
    expect(canTalkToOthers(2026, Date.UTC(2026, 11, 31, 20, 59))).toBe(false);
    expect(canTalkToOthers(2026, Date.UTC(2026, 11, 31, 21))).toBe(true);
});
