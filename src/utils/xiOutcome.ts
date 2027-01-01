import { formations } from '../data/formations';
import type { Player, XiPicksRecord, XiPredictionEntry, XiPredictionPlayer } from '../types';
import { localizePlayerName } from './playerDisplay';
import { fitsSlot } from './playerPosition';
import { XI_SIZE } from './xiPredictions';

/** Up to this many wrong players are named on the card; with more of them the faces say enough. */
const MAX_NAMED_MISSES = 3;

export interface XiOutcomePlayer {
    id: number | null;
    name: string;
    shortName: string;
    number: number | null;
    photo: string | null;
    /** In the official eleven. */
    started: boolean;
    /** Share of fans who picked the player; null while too few predicted. */
    percent: number | null;
}

export interface XiOutcome {
    picks: Array<XiOutcomePlayer & { left: number; top: number }>;
    /** Started, but the fan didn't have them. */
    missed: XiOutcomePlayer[];
    correct: number;
    points: number;
    /** Whether the few wrong players are named on the card. */
    hasNames: boolean;
}

/** Same rule as the server: one point each, 9 or 10 right add 2, all eleven add 5. */
const xiPointsFor = (correct: number) => correct + (correct === XI_SIZE ? 5 : correct >= 9 ? 2 : 0);

const ACCUSATIVE = ['', '’ini', '’sini', '’ünü', '’ünü', '’ini', '’sını', '’sini', '’ini', '’unu', '’unu'];

/** "11 oyuncudan 9’unu bildin", with the ending each number takes. */
export const describeCorrect = (correct: number): string => {
    if (correct >= XI_SIZE) return '11 oyuncunun hepsini bildin';
    if (correct <= 0) return '11 oyuncudan hiçbirini bilemedin';
    return `11 oyuncudan ${correct}${ACCUSATIVE[correct]} bildin`;
};

/** Saved formation names used to be cut after 16 letters, one short of the diamond. */
export const findFormation = (name: string | null | undefined): string | null =>
    Object.keys(formations).find((key) => key === name || (name?.length === 16 && key.startsWith(name))) ?? null;

const percentOf = (value: string) => Number.parseFloat(value);

/** Slot of every picked player. Predictions saved before places were kept get the ones the players fit best. */
const placePicks = (players: XiPredictionPlayer[], slots: string[], byId: Map<string, Player>): string[] => {
    const saved = players.map((player) => player.slot ?? '');
    if (new Set(saved).size === players.length && saved.every((slot) => slots.includes(slot))) return saved;

    const fits = (player: XiPredictionPlayer) => {
        const known = byId.get(String(player.id));
        return known ? slots.filter((slot) => fitsSlot(known, slot)) : [];
    };
    const placed = new Map<XiPredictionPlayer, string>();
    const taken = new Set<string>();
    for (const player of [...players].sort((left, right) => fits(left).length - fits(right).length)) {
        const slot = fits(player).find((candidate) => !taken.has(candidate));
        if (!slot) continue;
        placed.set(player, slot);
        taken.add(slot);
    }
    const free = slots.filter((slot) => !taken.has(slot));
    return players.map((player) => placed.get(player) ?? free.shift()!);
};

/** Lines of a formation from attack to goal, spread evenly so names never touch the row below. */
const lineTops = (slots: string[], positions: Record<string, { top: string }>): Map<string, number> => {
    const lines: Array<{ top: number; slots: string[] }> = [];
    for (const slot of [...slots].sort((left, right) => percentOf(positions[left].top) - percentOf(positions[right].top))) {
        const top = percentOf(positions[slot].top);
        const line = lines[lines.length - 1];
        if (line && top - line.top < 6) line.slots.push(slot);
        else lines.push({ top, slots: [slot] });
    }
    return new Map(lines.flatMap((line, index) => line.slots.map((slot) => [slot, 9 + (index * 80) / (lines.length - 1)] as const)));
};

/** The fan's eleven against the official one; null while either of them is not complete. */
export const buildXiOutcome = (entry: XiPredictionEntry | null, record: XiPicksRecord | null, squad: Player[]): XiOutcome | null => {
    const players = Object.values(entry?.players ?? {}).filter((player) => player?.id != null);
    const starters = Object.values(record?.starters ?? {}).filter((starter) => starter?.name);
    const pickedIds = new Set(players.map(({ id }) => String(id)));
    if (!entry || !record || players.length !== XI_SIZE || pickedIds.size !== XI_SIZE || starters.length !== XI_SIZE) return null;

    const byId = new Map(squad.map((player) => [String(player.id), player]));
    const nameOf = (id: number | null | undefined, name: string) => localizePlayerName(byId.get(String(id))?.name ?? name ?? '');
    const everyone = new Map([...players, ...starters].map((player) => [String(player.id ?? player.name), nameOf(player.id, player.name)]));
    const surnameOf = (name: string) => name.split(' ').pop() || name;
    const surnames = [...everyone.values()].map(surnameOf);

    const describe = (player: { id?: number | null; name: string; number?: number | null }, started: boolean): XiOutcomePlayer => {
        const known = byId.get(String(player.id));
        const name = nameOf(player.id, player.name);
        const surname = surnameOf(name);
        return {
            id: player.id ?? null,
            name,
            shortName: surnames.filter((other) => other === surname).length > 1 ? name : surname,
            number: known?.number ?? player.number ?? null,
            photo: known?.photo ?? null,
            started,
            percent: record.picks && record.predictions > 0 && player.id != null
                ? Math.round(((Number(record.picks[player.id]) || 0) / record.predictions) * 100)
                : null
        };
    };

    const formation = findFormation(entry.formation) ?? '4-2-3-1';
    const positions = (formations as Record<string, Record<string, { top: string; left: string }>>)[formation];
    const slots = Object.keys(positions);
    const places = placePicks(players, slots, byId);
    const tops = lineTops(slots, positions);
    const starterIds = new Set(starters.filter(({ id }) => id != null).map(({ id }) => String(id)));

    const picks = players
        .map((player, index) => ({
            ...describe(player, starterIds.has(String(player.id))),
            left: 50 + (percentOf(positions[places[index]].left) - 50) * 0.94,
            top: tops.get(places[index])!
        }))
        // From goal to attack, and from the right side to the left.
        .sort((left, right) => right.top - left.top || right.left - left.left);
    const missed = starters.filter(({ id }) => id == null || !pickedIds.has(String(id))).map((starter) => describe(starter, true));
    const correct = entry.correct ?? picks.filter(({ started }) => started).length;
    return {
        picks,
        missed,
        correct,
        points: entry.points ?? xiPointsFor(correct),
        hasNames: missed.length > 0 && missed.length <= MAX_NAMED_MISSES
    };
};
