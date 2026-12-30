import type { LeagueMatch } from '../types';

export interface MatchWeek {
    /** The round everyone is at, left out when moved matches make it unsure. */
    number: number | null;
    matches: LeagueMatch[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Turkey keeps this offset all year. */
const TURKEY_OFFSET_MS = 3 * 60 * 60 * 1000;
const TUESDAY = 2;
const FRIDAY = 5;

/** The day a match's block began: Friday to Monday, or Tuesday to Thursday for midweek rounds. */
const blockOf = (date: string): number => {
    const day = Math.floor((new Date(date).getTime() + TURKEY_OFFSET_MS) / DAY_MS);
    const weekday = new Date(day * DAY_MS).getUTCDay();
    const isMidweek = weekday >= TUESDAY && weekday < FRIDAY;
    return day - (isMidweek ? weekday - TUESDAY : (weekday - FRIDAY + 7) % 7);
};

/**
 * The season's matches by the days they are played on. ESPN gives no week number, so a block
 * is numbered only when most of the league plays the same one of its matches in it.
 */
export const listMatchWeeks = (matches: LeagueMatch[]): MatchWeek[] => {
    const sorted = [...matches].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const played = new Map<string, number>();
    const blocks = new Map<number, { matches: LeagueMatch[]; rounds: Map<number, number> }>();
    for (const match of sorted) {
        const [home, away] = [match.home.id, match.away.id].map((id) => {
            const count = (played.get(id) ?? 0) + 1;
            played.set(id, count);
            return count;
        });
        const key = blockOf(match.date);
        const block = blocks.get(key) ?? { matches: [], rounds: new Map<number, number>() };
        block.matches.push(match);
        if (home === away) block.rounds.set(home, (block.rounds.get(home) ?? 0) + 1);
        blocks.set(key, block);
    }
    return [...blocks.values()].map(({ matches: block, rounds }) => {
        const [number, count] = [...rounds].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
        return { number: count * 4 > played.size ? number : null, matches: block };
    });
};

/** The first week with a match still to play, or the last one of a finished season. */
export const findCurrentWeek = (weeks: MatchWeek[]): number => {
    const index = weeks.findIndex(({ matches }) => matches.some((match) => !match.completed && !match.postponed));
    return index === -1 ? weeks.length - 1 : index;
};
