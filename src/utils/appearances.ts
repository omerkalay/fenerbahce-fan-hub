import { localizePlayerName } from './playerDisplay';
import type { PlayerMatchRecord } from '../types';

export interface SeasonMatch {
    id: string;
    date: number;
    opponentName: string;
}

export interface PlayerAppearances {
    name: string;
    starts: number;
    /** Matches the player came on in. */
    substitute: number;
    /** By match id; a match without the player is missing. */
    roles: Record<string, 'started' | 'substitute'>;
}

export interface SeasonAppearances {
    matches: SeasonMatch[];
    players: PlayerAppearances[];
}

/** How many of the latest matches the player list in Kadro Kur looks at. */
export const RECENT_MATCHES = 5;

const isCounted = ({ league }: PlayerMatchRecord) => league !== 'club.friendly' && league !== 'turkiye-kupasi';

/** Who started or came on in the season's league and European matches, most used first. */
export const buildSeasonAppearances = (records: Record<string, PlayerMatchRecord>): SeasonAppearances => {
    const played = Object.entries(records)
        .filter(([, record]) => isCounted(record) && Object.values(record.players ?? {}).length > 0)
        .sort(([, left], [, right]) => left.date - right.date);
    const players = new Map<string, PlayerAppearances>();
    for (const [id, record] of played) {
        for (const row of Object.values(record.players)) {
            const name = localizePlayerName(row.name);
            const player = players.get(name) ?? { name, starts: 0, substitute: 0, roles: {} };
            player.roles[id] = row.started ? 'started' : 'substitute';
            player[row.started ? 'starts' : 'substitute'] += 1;
            players.set(name, player);
        }
    }
    return {
        matches: played.map(([id, { date, opponentName }]) => ({ id, date, opponentName })),
        players: [...players.values()].sort((left, right) => (
            (right.starts + right.substitute) - (left.starts + left.substitute)
            || right.starts - left.starts
            || left.name.localeCompare(right.name, 'tr')
        ))
    };
};

export interface RecentStarts {
    name: string;
    starts: number;
}

/** Starts in the latest league and European matches by player name; null before the season's fifth. */
export const countRecentStarts = ({ matches, players }: SeasonAppearances): RecentStarts[] | null => {
    const recent = matches.slice(-RECENT_MATCHES);
    if (recent.length < RECENT_MATCHES) return null;
    return players.map(({ name, roles }) => ({ name, starts: recent.filter(({ id }) => roles[id] === 'started').length }));
};
