import type { LeagueMatch, LiveLeagueMatch, StandingsRow } from '../types';
import { isFenerbahceTeamName } from '../theme/teamCrest';
import { projectStandings, type ProjectedRow, type ScoreEntries } from './leagueRace';

/** ESPN ids of Galatasaray, Beşiktaş and Trabzonspor; they stay the same every season. */
export const RIVAL_TEAM_IDS = ['432', '1895', '997'];

/** A finished match stays on Pano until this long after kick-off, about two hours after the whistle. */
const VISIBLE_MS = 4 * 60 * 60 * 1000;

const isRivalMatch = (match: LeagueMatch): boolean => (
    // Fenerbahçe's own derby already fills the match card.
    !isFenerbahceTeamName(match.home.name)
    && !isFenerbahceTeamName(match.away.name)
    && (RIVAL_TEAM_IDS.includes(match.home.id) || RIVAL_TEAM_IDS.includes(match.away.id))
);

/** On right now, or finished a short while ago. */
export const isRecentMatch = (match: LiveLeagueMatch, now = Date.now()): boolean => (
    match.state === 'live'
    || (match.state === 'finished' && now - new Date(match.date).getTime() < VISIBLE_MS)
);

export const getLiveScores = (today: LiveLeagueMatch[]): Record<string, string> => Object.fromEntries(today
    .filter((match) => match.state === 'live')
    .flatMap((match) => [
        [match.home.id, `${match.homeGoals}-${match.awayGoals}`],
        [match.away.id, `${match.awayGoals}-${match.homeGoals}`]
    ]));

export const pickRivalMatches = (today: LiveLeagueMatch[], now = Date.now()): LiveLeagueMatch[] => today
    .filter((match) => isRivalMatch(match) && isRecentMatch(match, now))
    .sort((a, b) => Number(b.state === 'live') - Number(a.state === 'live')
        || new Date(a.date).getTime() - new Date(b.date).getTime());

/**
 * The table is counted from the matches themselves: ESPN's own one may or may not hold
 * today's scores yet. The official rows only add points taken off by the league, which are
 * read from the row alone, because its idea of a running match can be an older score.
 */
const buildTable = (rows: StandingsRow[], played: LeagueMatch[]): ProjectedRow[] => {
    const start = rows.map((row): StandingsRow => ({
        ...row,
        points: Math.min(0, row.points - 3 * row.wins - row.draws),
        matches: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0
    }));
    const scores: ScoreEntries = Object.fromEntries(played.map((match) => [
        match.id, { home: match.homeGoals ?? 0, away: match.awayGoals ?? 0 }
    ]));
    return projectStandings(start, played.map((match) => ({ ...match, completed: false })), scores);
};

/**
 * The official rows, or the table counted from the finished matches alone while one is
 * being played: ESPN's own table may already hold that match, which would count it twice.
 */
export const withoutRunningMatches = (rows: StandingsRow[], season: LeagueMatch[], now = Date.now()): StandingsRow[] => {
    const isRunning = season.some((match) => !match.completed && !match.postponed && Date.parse(match.date) <= now);
    const finished = season.filter((match) => match.completed);
    if (!isRunning) return rows;
    return buildTable(rows, finished).map(({ previousRank: _previousRank, addedPoints: _addedPoints, ...row }) => row);
};

/** Whether the official rows still lack matches that the counted table has. */
export const isBehind = (official: StandingsRow[], counted: StandingsRow[]): boolean => {
    const countMatches = (rows: StandingsRow[]) => rows.reduce((total, row) => total + row.matches, 0);
    return countMatches(official) < countMatches(counted);
};

export interface LiveTable {
    now: ProjectedRow[];
    /** The same table without today's matches. */
    before: ProjectedRow[];
}

export const buildLiveTable = (
    rows: StandingsRow[],
    season: LeagueMatch[],
    today: LiveLeagueMatch[]
): LiveTable | null => {
    if (rows.length === 0) return null;
    const todayIds = new Set(today.map((match) => match.id));
    const earlier = season.filter((match) => match.completed && !todayIds.has(match.id));
    const started = today.filter((match) => match.state !== 'pre');
    if (earlier.length === 0) return null;
    return { before: buildTable(rows, earlier), now: buildTable(rows, [...earlier, ...started]) };
};

const readPlace = (table: ProjectedRow[]) => {
    const own = table.find((row) => isFenerbahceTeamName(row.team.name));
    if (!own) return null;
    const other = table[own.rank === 1 ? 1 : 0];
    return { rank: own.rank, gap: other ? Math.abs(other.points - own.points) : 0 };
};

export interface PlaceText {
    direction: 'up' | 'down' | 'same';
    place: string;
    gap: string;
}

/** What today's scores do to Fenerbahçe's place, in words. */
export const describePlace = (table: LiveTable, live: boolean): PlaceText | null => {
    const now = readPlace(table.now);
    const before = readPlace(table.before);
    if (!now || !before) return null;

    const direction = now.rank < before.rank ? 'up' : now.rank > before.rank ? 'down' : 'same';
    const place = direction === 'same'
        ? `${live ? 'Skorlar böyle kalırsa yine' : 'Yerimiz değişmedi,'} ${now.rank}. sıradayız`
        : live
            ? `Skorlar böyle kalırsa ${before.rank}. sıradan ${now.rank}. sıraya ${direction === 'up' ? 'çıkıyoruz' : 'düşüyoruz'}`
            : `${before.rank}. sıradan ${now.rank}. sıraya ${direction === 'up' ? 'çıktık' : 'düştük'}`;

    const other = now.rank === 1 ? 'En yakın rakiple' : 'Liderle';
    // Taking or losing the lead swaps who the gap is measured to, so only the new one is told.
    const comparable = (now.rank === 1) === (before.rank === 1);
    const gap = now.gap === 0
        ? `${other} puanlar eşit`
        : comparable && now.gap !== before.gap
            ? `${other} fark ${before.gap} puandan ${now.gap} puana ${now.gap < before.gap ? (live ? 'iniyor' : 'indi') : (live ? 'çıkıyor' : 'çıktı')}`
            : `${other} fark ${now.gap} puan`;
    return { direction, place, gap };
};

const LIVE_POLL_MS = 30_000;
const LATE_POLL_MS = 60_000;

/** How long to wait before asking again; null when nothing is left to play today. */
export const getNextPollDelay = (today: LiveLeagueMatch[], now = Date.now()): number | null => {
    if (today.some((match) => match.state === 'live')) return LIVE_POLL_MS;
    const waits = today.flatMap((match) => {
        const kickoff = new Date(match.date).getTime();
        if (match.state === 'pre') {
            if (match.postponed || now - kickoff > VISIBLE_MS) return [];
            return [Math.max(LATE_POLL_MS, kickoff - now)];
        }
        // Come back once more to let go of the finished match.
        const left = kickoff + VISIBLE_MS - now;
        return left > 0 ? [left] : [];
    });
    return waits.length > 0 ? Math.min(...waits) : null;
};
