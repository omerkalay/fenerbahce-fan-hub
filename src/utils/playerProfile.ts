import { findByPlayerName } from './playerIdentity';
import type { Player, PlayerMatchRecord, PlayerStat, PlayerStatusEntry, XiPicksRecord } from '../types';

export interface PlayerProfileMatch {
    id: string;
    date: number;
    opponentName: string;
    fenerbahceIsHome: boolean;
    score: { fenerbahce: string; opponent: string };
    started: boolean;
    in: number | null;
    out: number | null;
    goals: number;
    assists: number;
    yellowCards: number;
    redCards: number;
    rating: number | null;
}

/** The player's matches of a season, latest first. */
export const listPlayerMatches = (records: Record<string, PlayerMatchRecord>, name: string): PlayerProfileMatch[] => (
    Object.entries(records)
        .flatMap(([id, record]) => {
            const row = findByPlayerName(Object.values(record.players || {}), name);
            if (!row) return [];
            return [{
                id,
                date: Number(record.date),
                opponentName: record.opponentName,
                fenerbahceIsHome: record.fenerbahceIsHome !== false,
                score: record.score,
                started: row.started,
                in: row.in ?? null,
                out: row.out ?? null,
                goals: row.goals || 0,
                assists: row.assists || 0,
                yellowCards: row.yellowCards || 0,
                redCards: row.redCards || 0,
                rating: row.rating ?? null
            }];
        })
        .sort((left, right) => right.date - left.date)
);

export const averageRating = (matches: PlayerProfileMatch[]): { value: number; count: number } | null => {
    const ratings = matches.map((match) => match.rating).filter((rating): rating is number => rating != null);
    if (ratings.length === 0) return null;
    return { value: ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length, count: ratings.length };
};

/** Share of the season's scored İlk 11 predictions that included the player. */
export const summarizeXiPicks = (records: Record<string, XiPicksRecord>, playerId: number | undefined) => {
    if (playerId == null) return null;
    let predictions = 0;
    let picked = 0;
    for (const record of Object.values(records)) {
        predictions += Number(record.predictions) || 0;
        picked += Number(record.picks?.[playerId]) || 0;
    }
    return predictions > 0 ? { picked, predictions, percent: Math.round((picked / predictions) * 100) } : null;
};

export const findPlayerStatus = (entries: PlayerStatusEntry[], player: Player | null, name: string): PlayerStatusEntry | null => {
    const active = entries.filter((entry) => entry.status !== 'fit');
    return (player && active.find((entry) => entry.source === 'squad' && entry.playerId === String(player.id)))
        ?? findByPlayerName(active, name);
};

export const findPlayerStat = (stats: PlayerStat[], name: string): PlayerStat | null => findByPlayerName(stats, name);
