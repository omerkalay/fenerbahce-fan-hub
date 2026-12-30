import type { LeagueMatch } from '../types';

const dayFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' });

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

/** "15-18 Ocak", in the device's own clock. */
export const formatWeekRange = (matches: LeagueMatch[]): string => {
    const first = dayFormat.format(new Date(matches[0].date));
    const last = dayFormat.format(new Date(matches[matches.length - 1].date));
    // ESPN parks a week on one placeholder day until the league announces its kickoffs.
    if (matches.some((match) => !match.timeValid)) return `${first} haftası`;
    if (first === last) return first;
    const [firstDay, firstMonth] = first.split(' ');
    return last.endsWith(firstMonth) ? `${firstDay}-${last}` : `${first} - ${last}`;
};

/** The next matches of a week, topped up with the latest results once fewer are left. */
export const pickNextMatches = (matches: LeagueMatch[], count: number): LeagueMatch[] => {
    const next = matches.findIndex((match) => !match.completed && !match.postponed);
    const last = Math.max(0, matches.length - count);
    const start = next === -1 ? last : Math.min(next, last);
    return matches.slice(start, start + count);
};
