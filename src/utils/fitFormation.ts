import { formations } from '../data/formations';
import type { FormationName, PitchPlayers } from '../types';
import { fitsSlot, isSameJob } from './playerPosition';

const percent = (value: string) => Number.parseFloat(value);
/** More than any distance on the pitch: leaving someone out is the last resort. */
const LEFT_OUT = 1_000_000;

/**
 * Takes a lineup into another formation. A player only goes where they do the same job as before or
 * really play; who has no such place is left out and their place stays empty.
 */
export const fitFormation = (players: PitchPlayers, from: FormationName, to: FormationName): PitchPlayers => {
    if (from === to) return players;
    const old = formations[from];
    const next = formations[to];
    const slots = Object.keys(next);
    const placed = Object.entries(players).filter(([slot]) => old[slot]);
    const distance = (a: string, b: string) => (
        ((percent(old[a].left) - percent(next[b].left)) ** 2) + ((percent(old[a].top) - percent(next[b].top)) ** 2)
    );
    type Seating = { cost: number; result: PitchPlayers };
    // The cheapest seating for each set of taken places, one player at a time.
    let best = new Map<number, Seating>([[0, { cost: 0, result: {} }]]);
    for (const [slot, player] of placed) {
        const following = new Map<number, Seating>();
        const keep = (taken: number, cost: number, result: () => PitchPlayers) => {
            const known = following.get(taken);
            if (!known || cost < known.cost) following.set(taken, { cost, result: result() });
        };
        for (const [taken, { cost, result }] of best) {
            keep(taken, cost + LEFT_OUT, () => result);
            slots.forEach((target, index) => {
                const bit = 1 << index;
                if (taken & bit || !(isSameJob(slot, target) || fitsSlot(player, target))) return;
                keep(taken | bit, cost + distance(slot, target), () => ({ ...result, [target]: player }));
            });
        }
        best = following;
    }
    return [...best.values()].reduce((left, right) => (right.cost < left.cost ? right : left)).result;
};
