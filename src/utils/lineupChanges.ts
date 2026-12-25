import type { FixtureMatch, LineupPlayer } from '../types';
import { normalizeLookupKey } from './squadPhotoLookup';

export interface LineupChanges {
    /** The match the lineup is compared with. */
    opponentName: string;
    date: string;
    cameIn: string[];
    wentOut: string[];
}

const nameTokens = (name: string): string[] => normalizeLookupKey(name).split(' ').filter(Boolean).sort();

/** Names can differ between sources, so a shared shirt number needs only one shared name part. */
const isSamePlayer = (a: LineupPlayer, b: LineupPlayer): boolean => {
    const first = nameTokens(a.name);
    const second = nameTokens(b.name);
    if (first.join(' ') === second.join(' ')) return true;
    return Boolean(a.jersey) && String(a.jersey) === String(b.jersey)
        && first.some((part) => part.length >= 3 && second.includes(part));
};

/** The latest official match before this kickoff that has a lineup source; cup matches have none. */
export const findPreviousLineupMatch = (matches: FixtureMatch[], kickoffMs: number): FixtureMatch | null => (
    matches
        .filter((match) => match.summaryAvailable
            && match.status.completed
            && match.competitionGroup !== 'friendly'
            && new Date(match.date).getTime() < kickoffMs)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0] ?? null
);

/** Null unless both elevens are complete, so a half-loaded lineup never shows as changes. */
export const compareStarters = (
    current: LineupPlayer[] | undefined,
    previous: LineupPlayer[] | undefined,
): Pick<LineupChanges, 'cameIn' | 'wentOut'> | null => {
    if (current?.length !== 11 || previous?.length !== 11) return null;
    const missingFrom = (players: LineupPlayer[], others: LineupPlayer[]) => players
        .filter((player) => !others.some((other) => isSamePlayer(player, other)))
        .map((player) => player.name);
    return { cameIn: missingFrom(current, previous), wentOut: missingFrom(previous, current) };
};
