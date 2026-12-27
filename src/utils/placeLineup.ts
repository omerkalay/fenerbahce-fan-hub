import { buildRows } from '../components/match-lineups/formation-engine';
import { formations } from '../data/formations';
import type { FormationName, PitchPlayers, Player, TeamLineup } from '../types';
import { localizePlayerName } from './playerDisplay';
import { findByPlayerName } from './playerIdentity';

interface Spot { x: number; y: number }

/** Gives every spot the slot that keeps the total distance smallest. */
const matchSlots = (spots: Spot[], slots: Spot[]): { cost: number; order: number[] } => {
    // Index is the set of slots already taken, filled one spot at a time.
    const best: Array<{ cost: number; order: number[] } | undefined> = [{ cost: 0, order: [] }];
    const full = (1 << slots.length) - 1;
    for (let taken = 0; taken < full; taken += 1) {
        const state = best[taken];
        if (!state) continue;
        const spot = spots[state.order.length];
        slots.forEach((slot, index) => {
            if (taken & (1 << index)) return;
            const next = taken | (1 << index);
            const cost = state.cost + (spot.x - slot.x) ** 2 + (spot.y - slot.y) ** 2;
            if (!best[next] || cost < best[next]!.cost) best[next] = { cost, order: [...state.order, index] };
        });
    }
    return best[full]!;
};

export interface PlacedLineup {
    formation: FormationName;
    players: PitchPlayers;
    /** Starters who are no longer in the squad; their places stay empty. */
    missing: string[];
}

/**
 * Puts a match lineup on the Kadro Kur pitch, where Maç Merkezi draws it. A
 * formation Kadro Kur does not have becomes the closest one it has.
 */
export const placeLineup = (lineup: TeamLineup, squad: Player[]): PlacedLineup | null => {
    const spots = buildRows(lineup.formation ?? null, lineup.starters, lineup.formationSource).rows
        .flatMap(({ y, slots }) => slots.map(({ player, x }) => ({ player, x, y })));
    if (spots.length !== 11) return null;

    const [closest] = (Object.keys(formations) as FormationName[])
        .map((formation) => {
            const keys = Object.keys(formations[formation]);
            const slots = Object.values(formations[formation]).map(({ left, top }) => ({ x: parseFloat(left), y: parseFloat(top) }));
            return { formation, keys, ...matchSlots(spots, slots) };
        })
        .sort((left, right) => left.cost - right.cost);

    const players: PitchPlayers = {};
    const missing: string[] = [];
    spots.forEach(({ player }, index) => {
        const known = findByPlayerName(squad, player.name);
        if (known) players[closest.keys[closest.order[index]]] = known;
        else missing.push(localizePlayerName(player.name));
    });
    return { formation: closest.formation, players, missing };
};
