import type { NationalMatch, NationalPlayer } from '../types';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// Same window as the server's functions/utils/nationalMatches.js.
const SHOW_BEFORE_MS = 3 * DAY_MS;
const SHOW_AFTER_MS = 2 * DAY_MS;
/** Yesterday's results stay on Pano until today's first match is this close. */
const TODAY_LEAD_MS = 3 * HOUR_MS;

export interface NationalTotal {
    id: string;
    name: string;
    country: string;
    matches: number;
    minutes: number;
    /** A match without a known playing time is not part of `minutes`. */
    hasUnknown: boolean;
    goals: number;
    assists: number;
}

const DAY_KEY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' });
const DAY_LABEL = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' });
const WEEKDAY_LABEL = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', weekday: 'long'
});
const TIME_LABEL = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' });

const dayKey = (date: number) => DAY_KEY.format(date);
export const formatNationalDay = (date: number) => DAY_LABEL.format(date);
export const formatNationalTime = (date: number) => TIME_LABEL.format(date);
export const formatNationalWeekday = (date: number) => WEEKDAY_LABEL.format(date);

// The database gives lists with gaps back as objects and leaves empty ones out.
const toList = <T>(value: unknown): T[] => (
    value && typeof value === 'object' ? Object.values(value as Record<string, T>).filter(Boolean) : []
);

const playedSomeone = (match: NationalMatch) => match.players.some((player) => player.played);

/** Whether one of our players is, or was last time, in one of the two squads. */
const concernsUs = (match: NationalMatch): boolean => {
    if (match.unplayed) return false;
    if (match.state === 'post' && match.hasLineup) return playedSomeone(match);
    return match.players.length > 0 || (!match.hasLineup && match.expected.length > 0);
};

/** Matches of the current break, oldest first; empty outside a break. */
export const listNationalMatches = (value: unknown, now: number): NationalMatch[] => {
    const matches = toList<NationalMatch>((value as { matches?: unknown } | null)?.matches)
        .map((match) => ({ ...match, players: toList<NationalPlayer>(match.players), expected: toList<NationalMatch['expected'][number]>(match.expected) }))
        .filter(concernsUs)
        .sort((left, right) => left.date - right.date);
    const inBreak = matches.some((match) => match.date > now - SHOW_AFTER_MS && match.date < now + SHOW_BEFORE_MS);
    return inBreak ? matches : [];
};

/** The one match day Pano shows: today's once it is near, else the last one played, else the next. */
export const pickFocusDay = (matches: NationalMatch[], now: number): NationalMatch[] => {
    const live = matches.find((match) => match.state === 'in');
    const near = matches.find((match) => (
        match.state === 'pre' && match.date - TODAY_LEAD_MS <= now && dayKey(match.date) >= dayKey(now)
    ));
    const lastPlayed = matches.filter((match) => match.state !== 'pre').slice(-1)[0];
    const focus = live ?? near ?? lastPlayed ?? matches[0];
    return focus ? matches.filter((match) => dayKey(match.date) === dayKey(focus.date)) : [];
};

/** Each player's whole break, most minutes first. */
export const sumNationalPlayers = (matches: NationalMatch[]): NationalTotal[] => {
    const totals = new Map<string, NationalTotal>();
    for (const match of matches.filter((item) => item.state === 'post')) {
        for (const player of match.players.filter((item) => item.played)) {
            const total = totals.get(player.id) ?? {
                id: player.id,
                name: player.name,
                country: (player.teamId === match.home.id ? match.home : match.away).name,
                matches: 0, minutes: 0, hasUnknown: false, goals: 0, assists: 0
            };
            total.matches += 1;
            total.minutes += player.minutes ?? 0;
            total.hasUnknown ||= player.minutes == null;
            total.goals += player.goals;
            total.assists += player.assists;
            totals.set(player.id, total);
        }
    }
    return [...totals.values()].sort((left, right) => right.minutes - left.minutes || left.name.localeCompare(right.name, 'tr'));
};

export interface NationalRow {
    key: string;
    name: string;
    match: NationalMatch;
    /** The flag beside the match: the player's own country. */
    logo: string | null;
    minutes: number | null;
    /** What stands in place of the minutes, such as the kick-off time. */
    label: string;
    note: string;
    goals: number;
    assists: number;
}

const describePlayer = (match: NationalMatch, player: NationalPlayer): Pick<NationalRow, 'minutes' | 'label' | 'note'> => {
    const role = player.started ? 'İlk 11' : player.started === false ? 'Yedek' : '';
    if (match.state === 'pre') return { minutes: null, label: formatNationalTime(match.date), note: role };
    if (match.state === 'in') {
        if (!player.played) return { minutes: null, label: '', note: role };
        return { minutes: null, label: player.off ? 'Çıktı' : 'Oyunda', note: role };
    }
    if (!player.played) return { minutes: null, label: '', note: 'Süre almadı' };
    if (player.minutes == null) return { minutes: null, label: '', note: 'Süresi bilinmiyor' };
    return { minutes: player.minutes, label: '', note: role };
};

/** One row per player: scorers first, then the longest on the pitch, the bench last. */
export const listNationalRows = (matches: NationalMatch[]): NationalRow[] => matches.flatMap((match) => {
    const logoOf = (teamId: string) => (teamId === match.home.id ? match.home : match.away).logo ?? null;
    const known = match.players.map((player) => ({
        key: `${match.id}-${player.id}`,
        name: player.name,
        match,
        logo: logoOf(player.teamId),
        goals: player.goals,
        assists: player.assists,
        rank: [player.goals, player.assists, Number(player.played), player.minutes ?? 0, Number(!player.off), Number(player.started ?? false)],
        ...describePlayer(match, player)
    }));
    if (known.length > 0) return known;
    return match.expected.map(({ id, name, teamId }) => ({
        key: `${match.id}-${id}`,
        name,
        match,
        logo: logoOf(teamId),
        goals: 0,
        assists: 0,
        rank: [],
        minutes: null,
        label: match.state === 'pre' ? formatNationalTime(match.date) : '',
        note: match.state === 'pre' ? 'Son kadroda' : 'Süresi bilinmiyor'
    }));
}).sort((left, right) => {
    const index = [0, 1, 2, 3, 4, 5].find((place) => (left.rank[place] ?? 0) !== (right.rank[place] ?? 0));
    if (index === undefined) return left.match.date - right.match.date;
    return (right.rank[index] ?? 0) - (left.rank[index] ?? 0);
}).map(({ rank: _rank, ...row }) => row);

export const describeTotalMinutes = ({ minutes, hasUnknown }: NationalTotal): string => {
    if (!hasUnknown) return `${minutes} dk`;
    return minutes > 0 ? `${minutes}+ dk` : 'süresi bilinmiyor';
};
