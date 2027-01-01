import { findByPlayerName } from './playerIdentity';
import type { Player, PlayerMatchRecord, PlayerMatchRow, PlayerStat, PlayerStatusEntry, XiPicksRecord } from '../types';

/** Most important first; friendlies come last and never count towards a total. */
const COMPETITIONS = ['Süper Lig', 'Şampiyonlar Ligi', 'Avrupa Ligi', 'Konferans Ligi', 'Türkiye Kupası', 'Hazırlık'] as const;
export type PlayerCompetition = typeof COMPETITIONS[number];

export interface PlayerProfileMatch {
    id: string;
    competition: PlayerCompetition;
    date: number;
    opponentName: string;
    fenerbahceIsHome: boolean;
    score: { fenerbahce: string; opponent: string };
    started: boolean;
    in: number | null;
    out: number | null;
    /** Null when the source did not follow the match to the end. */
    minutes: number | null;
    goals: number;
    assists: number;
    yellowCards: number;
    redCards: number;
    rating: number | null;
}

const competitionOf = (league: string | null | undefined): PlayerCompetition => {
    if (league === 'club.friendly') return 'Hazırlık';
    if (league === 'turkiye-kupasi') return 'Türkiye Kupası';
    if (league?.startsWith('uefa.champions')) return 'Şampiyonlar Ligi';
    if (league?.startsWith('uefa.europa.conf')) return 'Konferans Ligi';
    return league?.startsWith('uefa.europa') ? 'Avrupa Ligi' : 'Süper Lig';
};

const minutesPlayed = (record: PlayerMatchRecord, row: PlayerMatchRow): number | null => {
    if (row.out == null && record.minutesUnknown) return null;
    const from = row.started ? 0 : row.in;
    if (from == null) return null;
    // Someone who came on in stoppage time still played.
    return Math.max(1, (row.out ?? record.length ?? 90) - from);
};

/** The player's matches of a season, latest first. */
export const listPlayerMatches = (records: Record<string, PlayerMatchRecord>, name: string): PlayerProfileMatch[] => (
    Object.entries(records)
        .flatMap(([id, record]) => {
            const row = findByPlayerName(Object.values(record.players || {}), name);
            if (!row) return [];
            return [{
                id,
                competition: competitionOf(record.league),
                date: Number(record.date),
                opponentName: record.opponentName,
                fenerbahceIsHome: record.fenerbahceIsHome !== false,
                score: record.score,
                started: row.started,
                in: row.in ?? null,
                out: row.out ?? null,
                minutes: minutesPlayed(record, row),
                goals: row.goals || 0,
                assists: row.assists || 0,
                yellowCards: row.yellowCards || 0,
                redCards: row.redCards || 0,
                rating: row.rating ?? null
            }];
        })
        .sort((left, right) => right.date - left.date)
);

/** Matches started, finished and won or drawn to nil; null while a counted match has no row yet. */
export const countCleanSheets = (matches: PlayerProfileMatch[], appearances: number): number | null => (
    matches.length > 0 && matches.length >= appearances
        ? matches.filter((match) => match.started && match.out == null && Number(match.score.opponent) === 0).length
        : null
);

export const averageRating = (matches: PlayerProfileMatch[]): { value: number; count: number } | null => {
    const ratings = matches.map((match) => match.rating).filter((rating): rating is number => rating != null);
    if (ratings.length === 0) return null;
    return { value: ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length, count: ratings.length };
};

export interface PlayingTime {
    matches: number;
    minutes: number;
    /** False when some minutes are missing from the sum. */
    complete: boolean;
    goals: number;
    assists: number;
}

const sumMatches = (played: PlayerProfileMatch[]): PlayingTime => ({
    matches: played.length,
    minutes: played.reduce((sum, match) => sum + (match.minutes ?? 0), 0),
    complete: played.every((match) => match.minutes != null),
    goals: played.reduce((sum, match) => sum + match.goals, 0),
    assists: played.reduce((sum, match) => sum + match.assists, 0)
});

export const isEuropean = (name: PlayerCompetition) => ['Şampiyonlar Ligi', 'Avrupa Ligi', 'Konferans Ligi'].includes(name);

const listCompetitions = (matches: PlayerProfileMatch[]) => COMPETITIONS.flatMap((name) => {
    const played = matches.filter((match) => match.competition === name);
    return played.length > 0 ? [{ name, ...sumMatches(played) }] : [];
});

/**
 * Playing time per competition and the total without friendlies. ESPN's count
 * of league and European appearances tells whether a match row is still missing,
 * and its goals and assists win, because Süper Lig match events lack assists.
 */
export const summarizePlayingTime = (matches: PlayerProfileMatch[], stat: PlayerStat | null) => {
    const official = matches.filter((match) => match.competition !== 'Hazırlık');
    const counted = official.filter((match) => match.competition !== 'Türkiye Kupası').length;
    const total = sumMatches(official);
    return {
        total: { ...total, complete: total.complete && counted >= (stat?.appearances ?? 0) },
        competitions: listCompetitions(matches).map((entry, _, all) => {
            if (!stat) return entry;
            if (entry.name === 'Süper Lig') return { ...entry, goals: stat.leagueGoals, assists: stat.leagueAssists };
            // The season numbers hold all European cups together.
            const onlyEuropean = isEuropean(entry.name) && all.filter(({ name }) => isEuropean(name)).length === 1;
            return onlyEuropean ? { ...entry, goals: stat.europaGoals, assists: stat.europaAssists } : entry;
        })
    };
};

/** Share of the season's İlk 11 predictions that included the player. */
export const summarizeXiPicks = (records: Record<string, XiPicksRecord>, playerId: number | undefined) => {
    if (playerId == null) return null;
    let predictions = 0;
    let picked = 0;
    for (const record of Object.values(records)) {
        // Matches with few predictions don't tell who was picked.
        if (!record.picks) continue;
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
