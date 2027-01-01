import { isFenerbahceTeamName } from '../theme/teamCrest';
import { contributionFor, buildContributionMap, formatRating, listPostMatchStandouts } from './lineupContributions';
import { normalizeMatchLineups } from './lineupData';
import { describeFullTime, liveTeamLogo } from './liveTeam';
import { localizeTeamName } from './localize';
import { listScorerLines, mergeScorerLines, type ScorerLine } from './matchScorers';
import { localizePlayerName } from './playerDisplay';
import { CORRECT_OUTCOME_POINTS, EXACT_SCORE_POINTS, predictionPoints } from './predictions';
import { resolveTeamCrest } from '../theme/teamCrest';
import type { LiveMatchData, MotmResultSummary, ScorePredictionValue } from '../types';

const SAME_MATCH_WINDOW_MS = 12 * 60 * 60 * 1000;

export interface MatchCardPlayer {
    label: string;
    name: string;
    /** Goals and assists, such as "1 gol, 1 asist". */
    note: string;
    value: string;
    valueNote: string;
    photo: string | null;
}

export interface MatchCardPrediction {
    score: string;
    result: string;
}

/** A goal or a red card: "Talisca 18'". */
export interface MatchCardRow {
    name: string;
    minute: string;
    isRedCard: boolean;
}

export interface MatchCardTeam {
    name: string;
    logo: string | null;
    score: string;
    rows: MatchCardRow[];
}

export interface MatchCardData {
    competition: string;
    date: string;
    /** "Maç Sonu", or the shootout that decided the match. */
    ending: string;
    decidedOnPenalties: boolean;
    home: MatchCardTeam;
    away: MatchCardTeam;
    player: MatchCardPlayer | null;
    prediction: MatchCardPrediction | null;
}

/** A prediction and, once the match is scored, the points it earned. */
type GradedPrediction = ScorePredictionValue & { points?: number };

export interface MatchCardSource {
    match: LiveMatchData;
    competition: string;
    kickoffAt: number;
    /** The recorded man of the match, once voting has closed. */
    winner: MotmResultSummary | null;
    prediction: GradedPrediction | null;
    findPhoto: (name: string) => string | null;
}

const MAX_ROWS = 6;

/** One row per goal; a side with more than the picture holds gets one row per player. */
const toRows = (lines: ScorerLine[]): MatchCardRow[] => (
    (lines.length > MAX_ROWS ? mergeScorerLines(lines) : lines).map(({ name, minute, isRedCard }) => ({ name, minute, isRedCard }))
);

const isFenerbahceHome = (match: LiveMatchData): boolean => (
    isFenerbahceTeamName(match.homeTeam?.name)
);

/** Fenerbahçe's best rated player; matches without ratings show the fans' recorded winner. */
const pickPlayer = ({ match, winner, findPhoto }: MatchCardSource): MatchCardPlayer | null => {
    const lineup = normalizeMatchLineups(match.lineups)[isFenerbahceHome(match) ? 'home' : 'away'];
    const contributions = buildContributionMap(match.events, lineup?.teamId);
    const describe = (name: string, label: string, value = '', valueNote = ''): MatchCardPlayer => {
        const made = contributionFor(contributions, { name });
        return {
            label,
            name: localizePlayerName(name),
            note: [made?.goals ? `${made.goals} gol` : '', made?.assists ? `${made.assists} asist` : ''].filter(Boolean).join(', '),
            value,
            valueNote,
            photo: findPhoto(name)
        };
    };

    const best = listPostMatchStandouts(lineup, match.events, 1)[0];
    const rating = formatRating(best?.rating ?? undefined);
    if (best && rating) return describe(best.player.name, "Fenerbahçe'nin en iyisi", rating, 'SofaScore');
    if (!winner?.winnerName) return null;
    const { winnerName, votes, totalVotes } = winner;
    return votes && totalVotes
        ? describe(winnerName, 'Maçın Oyuncusu', `%${Math.round((votes / totalVotes) * 100)}`, 'oy')
        : describe(winnerName, 'Maçın Oyuncusu');
};

/**
 * Whether the score can be another one than after 90 minutes, which the
 * predictions are about: a shootout, a late goal, or one whose minute is unknown.
 */
const canDifferFromRegulation = ({ shootout, events }: LiveMatchData): boolean => (
    Boolean(shootout) || (events ?? []).some((event) => event.isGoal && !(Number.parseInt(event.clock ?? '', 10) <= 90))
);

const describePrediction = ({ match, prediction }: MatchCardSource): MatchCardPrediction | null => {
    if (!prediction) return null;
    const isHome = isFenerbahceHome(match);
    const home = Number(match.homeTeam?.score);
    const away = Number(match.awayTeam?.score);
    if (!Number.isInteger(home) || !Number.isInteger(away)) return null;
    // The awarded points follow the 90-minute score, so after extra time the card waits for them.
    if (prediction.points == null && canDifferFromRegulation(match)) return null;
    const points = prediction.points ?? predictionPoints(prediction, { fenerbahce: isHome ? home : away, opponent: isHome ? away : home });
    return {
        score: isHome ? `${prediction.fenerbahce}-${prediction.opponent}` : `${prediction.opponent}-${prediction.fenerbahce}`,
        result: points === EXACT_SCORE_POINTS ? 'Tam skor' : points === CORRECT_OUTCOME_POINTS ? 'Doğru sonuç' : 'Tutmadı'
    };
};

export const buildMatchCard = (source: MatchCardSource): MatchCardData => {
    const { match, competition, kickoffAt } = source;
    const team = (side: 'homeTeam' | 'awayTeam', fallback: string): MatchCardTeam => {
        const value = match[side];
        const name = localizeTeamName(value?.name || fallback);
        return {
            name,
            logo: resolveTeamCrest({ defaultSrc: liveTeamLogo(value), teamName: name }),
            score: String(value?.score ?? '0'),
            rows: toRows(listScorerLines(match.events ?? [], String(value?.id ?? ''), name))
        };
    };
    return {
        competition,
        date: new Date(kickoffAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' }),
        ending: describeFullTime(match),
        decidedOnPenalties: Boolean(match.shootout),
        home: team('homeTeam', 'Ev Sahibi'),
        away: team('awayTeam', 'Deplasman'),
        player: pickPlayer(source),
        prediction: describePrediction(source)
    };
};

/**
 * Finds a past match in a fan's prediction history. The history is keyed by
 * SofaScore ids while fixtures carry ESPN ids, so the kickoff links them.
 */
export const findPredictionByKickoff = (
    history: Record<string, Partial<ScorePredictionValue> & { kickoffAt?: number | null }> | null,
    kickoffAt: number
): GradedPrediction | null => {
    const entry = Object.values(history ?? {}).find((item) => (
        item?.kickoffAt != null && Math.abs(Number(item.kickoffAt) - kickoffAt) < SAME_MATCH_WINDOW_MS
    ));
    return toPrediction(entry);
};

export const toPrediction = (value: unknown): GradedPrediction | null => {
    const entry = value as Partial<GradedPrediction> | null | undefined;
    return Number.isInteger(entry?.fenerbahce) && Number.isInteger(entry?.opponent)
        ? {
            fenerbahce: entry!.fenerbahce!,
            opponent: entry!.opponent!,
            ...(Number.isInteger(entry!.points) ? { points: entry!.points } : {})
        }
        : null;
};
