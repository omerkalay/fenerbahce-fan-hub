import type { LeagueMatch, StandingsRow } from '../types';
import { getPendingMatches } from './leagueRace';
import { collectGoals, getCorrections, simulate, toShares, type Model, type Strength } from './titleChances';
import { FENERBAHCE_ESPN_ID } from './uefaTies';

export interface EuropePair {
    top24: number;
    top8: number;
}

export interface EuropeChances {
    now: EuropePair;
    /** Chance of each final place, the first one first. */
    places: number[];
    next: { match: LeagueMatch; isHome: boolean; win: EuropePair; draw: EuropePair; loss: EuropePair } | null;
    points: number;
    ownRemaining: number;
    remaining: number;
    /** How often each final points total was enough for the top 24. */
    enough: Array<{ points: number; top24: number }>;
}

const RUNS = 12_000;
const DOUBT = 1e-6;
/** Points totals seen less often than this say too little. */
const MIN_RUNS_PER_TOTAL = 60;

// Tuned on the Champions League phases of 2025 and 2026.
const PRIOR_MATCHES = 12;
const PRIOR_SHARE = 0.4;
/** Clubs that were not in last season's league phase. */
const NEWCOMER: Strength = { attack: 0.95, defence: 1.05 };
const STRENGTH_ROUNDS = 3;

/** Goals per team in this league phase, weighed by who they played and pulled towards last season's one. */
export const buildEuropeModel = (played: LeagueMatch[], previous: LeagueMatch[], teamIds: string[]): Model => {
    const last = collectGoals(previous);
    const current = collectGoals(played);
    const lastGoals = (last.home + last.away) / last.matches / 2;
    const goals = (current.home + current.away + last.home + last.away) / (current.matches + last.matches) / 2;
    const homeEdge = Math.sqrt((last.home + current.home) / Math.max(1, last.away + current.away));
    const priors = new Map(teamIds.map((id): [string, Strength] => {
        const before = last.teams.get(id);
        return [id, before ? {
            attack: 1 + PRIOR_SHARE * (before.scored / before.matches / lastGoals - 1),
            defence: 1 + PRIOR_SHARE * (before.conceded / before.matches / lastGoals - 1)
        } : NEWCOMER];
    }));
    let strengths = priors;
    // A goal against a strong defence says more, so each round weighs the goals with the strengths of the last one.
    for (let round = 0; round < STRENGTH_ROUNDS; round += 1) {
        const known = strengths;
        const sums = new Map(teamIds.map((id) => [id, { scored: 0, expectedScored: 0, conceded: 0, expectedConceded: 0 }]));
        const add = (id: string, rivalId: string, scored: number, conceded: number, edge: number) => {
            const sum = sums.get(id);
            const rival = known.get(rivalId);
            if (!sum || !rival) return;
            sum.scored += scored;
            sum.expectedScored += goals * edge * rival.defence;
            sum.conceded += conceded;
            sum.expectedConceded += goals / edge * rival.attack;
        };
        for (const { home, away, homeGoals, awayGoals } of played) {
            add(home.id, away.id, homeGoals!, awayGoals!, homeEdge);
            add(away.id, home.id, awayGoals!, homeGoals!, 1 / homeEdge);
        }
        const pull = PRIOR_MATCHES * goals;
        strengths = new Map(teamIds.map((id): [string, Strength] => {
            const sum = sums.get(id)!;
            const prior = priors.get(id)!;
            return [id, {
                attack: (sum.scored + pull * prior.attack) / (sum.expectedScored + pull),
                defence: (sum.conceded + pull * prior.defence) / (sum.expectedConceded + pull)
            }];
        }));
    }
    return { strengths, goals, homeEdge };
};

const toPair = (counts: number[]): EuropePair => {
    const shares = toShares(counts);
    // Matches are left, so no place is fully safe or gone yet.
    const sum = (size: number) => Math.min(1 - DOUBT, Math.max(DOUBT, shares.slice(0, size).reduce((total, share) => total + share, 0)));
    return { top24: sum(24), top8: sum(8) };
};

/** The totals still in doubt, and the first one that is as good as safe. */
const listEnough = (byPoints: Map<number, number[]>): EuropeChances['enough'] => {
    const totals = [...byPoints]
        .filter(([, counts]) => counts.reduce((sum, count) => sum + count, 0) >= MIN_RUNS_PER_TOTAL)
        .map(([points, counts]) => ({ points, top24: toPair(counts).top24 }))
        .sort((left, right) => left.points - right.points);
    const safe = totals.find(({ top24 }) => top24 > 0.99);
    return totals.filter((total) => total === safe || (total.top24 >= 0.01 && total.top24 <= 0.99));
};

/** Null when there is nothing left to play or to count from, or when the caller has left. */
export const calculateEuropeChances = async (
    rows: StandingsRow[],
    matches: LeagueMatch[],
    previous: LeagueMatch[],
    isCancelled: () => boolean = () => false,
    runs = RUNS
): Promise<EuropeChances | null> => {
    const ownId = FENERBAHCE_ESPN_ID;
    const teamIds = [...new Set(matches.flatMap((match) => [match.home.id, match.away.id]))];
    const last = previous.filter((match) => match.completed);
    const pending = getPendingMatches(matches);
    if (!teamIds.includes(ownId) || last.length === 0 || pending.length === 0) return null;

    const played = matches.filter((match) => match.completed);
    const isOwn = (match: LeagueMatch) => match.home.id === ownId || match.away.id === ownId;
    const nextMatch = pending.find((match) => isOwn(match) && !match.postponed) ?? null;
    const corrections = getCorrections(rows, played);
    const counts = await simulate({
        played,
        pending,
        model: buildEuropeModel(played, last, teamIds),
        teamIds,
        ownId,
        corrections,
        runs,
        nextId: nextMatch?.id,
        scoredBreaksTies: true,
        isCancelled
    });
    if (!counts) return null;

    const [loss, draw, win] = counts.byResult.map(toPair);
    const earned = played.filter(isOwn).reduce((sum, match) => {
        const difference = (match.homeGoals! - match.awayGoals!) * (match.home.id === ownId ? 1 : -1);
        return sum + (difference > 0 ? 3 : difference === 0 ? 1 : 0);
    }, corrections.get(ownId) ?? 0);
    return {
        now: toPair(counts.places),
        places: toShares(counts.places),
        next: nextMatch && { match: nextMatch, isHome: nextMatch.home.id === ownId, win, draw, loss },
        points: earned,
        ownRemaining: pending.filter(isOwn).length,
        remaining: pending.length,
        enough: listEnough(counts.byPoints)
    };
};
