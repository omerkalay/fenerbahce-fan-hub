import type { LeagueMatch, StandingsRow } from '../types';
import { isFenerbahceTeamName } from '../theme/teamCrest';
import { getPendingMatches, groupByWeek } from './leagueRace';

export interface ChancePair {
    title: number;
    topFour: number;
}

export interface NextMatchChances {
    match: LeagueMatch;
    isHome: boolean;
    win: ChancePair;
    draw: ChancePair;
    loss: ChancePair;
}

export interface TitleChances {
    now: ChancePair;
    /** Chance of each final place, the title first. */
    places: number[];
    next: NextMatchChances | null;
    /** Fenerbahçe's points today and matches left. */
    points: number;
    ownRemaining: number;
    remaining: number;
    /** How often each final points total was enough for the title. */
    enough: Array<{ points: number; title: number }>;
}

export interface Strength {
    attack: number;
    defence: number;
}

export interface Model {
    strengths: Map<string, Strength>;
    goals: number;
    homeEdge: number;
}

const RUNS = 12_000;
const HISTORY_RUNS = 1_200;
/** Short steps, so the page keeps answering touches while it counts. */
const RUNS_PER_STEP = 200;
const EUROPE_PLACES = 4;
/** Points totals seen less often than this say too little. */
const MIN_RUNS_PER_TOTAL = 40;
const SHOWN_TOTALS = 6;
/** Stands for what never happened in the played seasons but still can. */
const DOUBT = 1e-6;

// Tuned on the 2023-2025 seasons, half way through each.
const PRIOR_MATCHES = 12;
const PRIOR_SHARE = 0.6;
const PROMOTED: Strength = { attack: 0.85, defence: 1.15 };
const STRENGTH_SPREAD = 0.18;
const PRIOR_GOAL_MATCHES = 150;

/** A fixed seed: the same results always give the same numbers. */
const createRandom = (seed: number) => () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
};

export const collectGoals = (played: LeagueMatch[]) => {
    const teams = new Map<string, { matches: number; scored: number; conceded: number }>();
    let home = 0;
    let away = 0;
    const add = (id: string, scored: number, conceded: number) => {
        const team = teams.get(id) ?? { matches: 0, scored: 0, conceded: 0 };
        teams.set(id, { matches: team.matches + 1, scored: team.scored + scored, conceded: team.conceded + conceded });
    };
    for (const match of played) {
        const homeGoals = match.homeGoals ?? 0;
        const awayGoals = match.awayGoals ?? 0;
        add(match.home.id, homeGoals, awayGoals);
        add(match.away.id, awayGoals, homeGoals);
        home += homeGoals;
        away += awayGoals;
    }
    return { teams, home, away, matches: played.length };
};

/** Goals per team from this season, pulled towards last season while few matches are played. */
export const buildModel = (played: LeagueMatch[], previous: LeagueMatch[], teamIds: string[]): Model => {
    const current = collectGoals(played);
    const last = collectGoals(previous.filter((match) => match.completed));
    const lastGoals = (last.home + last.away) / last.matches / 2;
    const goals = ((current.home + current.away) / 2 + PRIOR_GOAL_MATCHES * lastGoals) / (current.matches + PRIOR_GOAL_MATCHES);
    const strengths = new Map(teamIds.map((id): [string, Strength] => {
        const before = last.teams.get(id);
        const prior = before ? {
            attack: 1 + PRIOR_SHARE * (before.scored / before.matches / lastGoals - 1),
            defence: 1 + PRIOR_SHARE * (before.conceded / before.matches / lastGoals - 1)
        } : PROMOTED;
        const now = current.teams.get(id) ?? { matches: 0, scored: 0, conceded: 0 };
        const blend = (made: number, expected: number) => (made / goals + PRIOR_MATCHES * expected) / (now.matches + PRIOR_MATCHES);
        return [id, { attack: blend(now.scored, prior.attack), defence: blend(now.conceded, prior.defence) }];
    }));
    return { strengths, goals, homeEdge: Math.sqrt(last.home / Math.max(1, last.away)) };
};

/** The best and the worst place the points still allow, both from 0. */
type Reach = [best: number, worst: number];

/** Null once no match left can move the own team: the places counted are then the final ones. */
const getReach = (points: ArrayLike<number>, left: number[], own: number): Reach | null => {
    const canMeet = (team: number) => points[team] <= points[own] + 3 * left[own] && points[team] + 3 * left[team] >= points[own];
    if (left.every((matches, team) => matches === 0 || !canMeet(team))) return null;
    let best = 0;
    let worst = 0;
    for (let team = 0; team < left.length; team += 1) {
        if (team === own) continue;
        if (points[team] > points[own] + 3 * left[own]) best += 1;
        if (points[team] + 3 * left[team] >= points[own]) worst += 1;
    }
    return [best, worst];
};

const pause = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

interface Simulation {
    played: LeagueMatch[];
    pending: LeagueMatch[];
    model: Model;
    teamIds: string[];
    ownId: string;
    /** Points taken away or given by the league, by team. */
    corrections: Map<string, number>;
    runs: number;
    nextId?: string;
    /** The Süper Lig looks at the matches between level teams before the goal difference; UEFA does not. */
    mutualBreaksTies?: boolean;
    isCancelled: () => boolean;
}

/** Plays the pending matches many times and counts Fenerbahçe's final places, also for each result of the next match. */
export const simulate = async ({ played, pending, model, teamIds, ownId, corrections, runs, nextId, mutualBreaksTies = false, isCancelled }: Simulation) => {
    const index = new Map(teamIds.map((id, position) => [id, position]));
    const size = teamIds.length;
    const own = index.get(ownId)!;
    const points = Float64Array.from(teamIds, (id) => corrections.get(id) ?? 0);
    const goalDiff = new Float64Array(size);
    const scored = new Float64Array(size);
    // Points and goal difference against each other team; row by row, one per team.
    const mutualPoints = new Float64Array(size * size);
    const mutualDiff = new Float64Array(size * size);
    const addResult = ([p, d, s, mp, md]: Float64Array[], home: number, away: number, homeGoals: number, awayGoals: number) => {
        const difference = homeGoals - awayGoals;
        d[home] += difference;
        d[away] -= difference;
        s[home] += homeGoals;
        s[away] += awayGoals;
        const homePoints = difference > 0 ? 3 : difference === 0 ? 1 : 0;
        const awayPoints = difference < 0 ? 3 : difference === 0 ? 1 : 0;
        p[home] += homePoints;
        p[away] += awayPoints;
        mp[home * size + away] += homePoints;
        mp[away * size + home] += awayPoints;
        md[home * size + away] += difference;
        md[away * size + home] -= difference;
    };
    for (const match of played) {
        addResult([points, goalDiff, scored, mutualPoints, mutualDiff], index.get(match.home.id)!, index.get(match.away.id)!, match.homeGoals!, match.awayGoals!);
    }
    const games = pending.map((match) => {
        const home = model.strengths.get(match.home.id)!;
        const away = model.strengths.get(match.away.id)!;
        return {
            isNext: match.id === nextId,
            home: index.get(match.home.id)!,
            away: index.get(match.away.id)!,
            homeGoals: model.goals * model.homeEdge * home.attack * away.defence,
            awayGoals: model.goals / model.homeEdge * away.attack * home.defence
        };
    });

    const next = games.find((game) => game.isNext);
    const left = teamIds.map((_, team) => games.filter(({ home, away }) => home === team || away === team).length);
    const reach = getReach(points, left, own);
    const reachByResult = [0, 1, 2].map((result) => {
        if (!next) return reach;
        const rival = next.home === own ? next.away : next.home;
        const then = [...points];
        then[own] += [0, 1, 3][result];
        then[rival] += [3, 1, 0][result];
        return getReach(then, left.map((matches, team) => (team === own || team === rival ? matches - 1 : matches)), own);
    });

    const random = createRandom(1907);
    const drawGoals = (expected: number) => {
        let share = Math.exp(-expected);
        let left = random() - share;
        let goals = 0;
        while (left > 0 && goals < 15) {
            goals += 1;
            share *= expected / goals;
            left -= share;
        }
        return goals;
    };
    const drawForm = () => Math.exp(STRENGTH_SPREAD * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()));

    const places = new Array<number>(size).fill(0);
    // Rows: next match lost, drawn, won.
    const byResult = [0, 1, 2].map(() => new Array<number>(size).fill(0));
    // Fenerbahçe's final points, and the places they led to.
    const byPoints = new Map<number, number[]>();
    const p = new Float64Array(size);
    const d = new Float64Array(size);
    const s = new Float64Array(size);
    const mp = new Float64Array(size * size);
    const md = new Float64Array(size * size);
    const table = [p, d, s, mp, md];
    const attack = new Float64Array(size);
    const defence = new Float64Array(size);
    for (let run = 0; run < runs; run += 1) {
        if (run > 0 && run % RUNS_PER_STEP === 0) {
            await pause();
            if (isCancelled()) return null;
        }
        p.set(points);
        d.set(goalDiff);
        s.set(scored);
        mp.set(mutualPoints);
        md.set(mutualDiff);
        for (let team = 0; team < size; team += 1) {
            attack[team] = drawForm();
            defence[team] = drawForm();
        }
        const getPlace = () => {
            let place = 0;
            const level: number[] = [];
            for (let team = 0; team < size; team += 1) {
                if (p[team] === p[own]) level.push(team);
                else if (p[team] > p[own]) place += 1;
            }
            const against = (values: Float64Array, team: number) => level.reduce((sum, other) => sum + values[team * size + other], 0);
            for (const team of level) {
                if (team === own) continue;
                const mutual = mutualBreaksTies ? against(mp, team) - against(mp, own) || against(md, team) - against(md, own) : 0;
                const lead = mutual || d[team] - d[own] || s[team] - s[own];
                if (lead > 0 || (lead === 0 && random() < 0.5)) place += 1;
            }
            return place;
        };
        const count = (place: number) => {
            places[place] += 1;
            const reached = byPoints.get(p[own]) ?? new Array<number>(size).fill(0);
            reached[place] += 1;
            byPoints.set(p[own], reached);
        };
        let nextScored = 0;
        let nextConceded = 0;
        for (const game of games) {
            const homeGoals = drawGoals(game.homeGoals * attack[game.home] * defence[game.away]);
            const awayGoals = drawGoals(game.awayGoals * attack[game.away] * defence[game.home]);
            if (game === next) [nextScored, nextConceded] = game.home === own ? [homeGoals, awayGoals] : [awayGoals, homeGoals];
            else addResult(table, game.home, game.away, homeGoals, awayGoals);
        }
        if (!next) {
            count(getPlace());
            continue;
        }
        // The rest of the season stays the same while the next match ends in each of the three ways.
        const rival = next.home === own ? next.away : next.home;
        const cells = [[own, rival], [own, rival], [own, rival], [own * size + rival, rival * size + own], [own * size + rival, rival * size + own]];
        const before = table.map((values, index) => cells[index].map((cell) => values[cell]));
        for (let result = 0; result < 3; result += 1) {
            const happened = Math.sign(nextScored - nextConceded) === result - 1;
            table.forEach((values, index) => { cells[index].forEach((cell, side) => { values[cell] = before[index][side]; }); });
            if (happened) addResult(table, own, rival, nextScored, nextConceded);
            else addResult(table, own, rival, result === 2 ? 1 : 0, result === 0 ? 1 : 0);
            const place = getPlace();
            byResult[result][place] += 1;
            if (happened) count(place);
        }
    }
    return { places, byResult, byPoints, reach, reachByResult };
};

export const toShares = (counts: number[]): number[] => {
    const total = counts.reduce((sum, count) => sum + count, 0);
    return counts.map((count) => (total ? count / total : 0));
};

/** Thousands of played seasons can all end the same way long before the points settle it. */
const keepDoubt = (share: number, reach: Reach | null, from: number, to: number): number => {
    if (!reach) return Math.min(1, share);
    const [best, worst] = reach;
    if (worst < from || best > to) return 0;
    if (best >= from && worst <= to) return 1;
    return Math.min(1 - DOUBT, Math.max(DOUBT, share));
};

const toPlaces = (counts: number[], reach: Reach | null): number[] =>
    toShares(counts).map((share, place) => keepDoubt(share, reach, place, place));

const toPair = (counts: number[], reach: Reach | null): ChancePair => ({
    title: toPlaces(counts, reach)[0],
    topFour: keepDoubt(toShares(counts).slice(0, EUROPE_PLACES).reduce((sum, share) => sum + share, 0), reach, 0, EUROPE_PLACES - 1)
});

/**
 * Totals from one that rarely wins the title up to the first one that nearly
 * always does, or to the highest one reached. At most SHOWN_TOTALS of them.
 */
export const listEnoughForTitle = (byPoints: Map<number, number[]>, runs: number): TitleChances['enough'] => {
    const least = Math.min(MIN_RUNS_PER_TOTAL, runs / 300);
    const totals = [...byPoints]
        .filter(([, counts]) => counts.reduce((sum, count) => sum + count, 0) >= least)
        .map(([points, counts]) => ({ points, title: Math.min(1 - DOUBT, toShares(counts)[0]) }))
        .sort((left, right) => left.points - right.points);
    const first = totals.findIndex(({ title }) => title >= 0.05);
    if (first < 0) return [];
    const safe = totals.findIndex(({ title }) => title > 0.95);
    const open = totals.slice(first, safe < 0 ? undefined : safe + 1);
    const step = Math.max(1, Math.ceil((open.length - 1) / (SHOWN_TOTALS - 1)));
    // Counted from the top, so the total that is as good as enough is always there.
    return open.filter((_, index) => (open.length - 1 - index) % step === 0);
};

/** The league's own table minus the points from results, once both know the same matches. */
export const getCorrections = (rows: StandingsRow[], played: LeagueMatch[]): Map<string, number> => {
    const corrections = new Map<string, number>();
    for (const row of rows) {
        const own = played.filter((match) => match.home.id === row.team.id || match.away.id === row.team.id);
        if (own.length !== row.matches) continue;
        const earned = own.reduce((sum, match) => {
            const difference = (match.homeGoals! - match.awayGoals!) * (match.home.id === row.team.id ? 1 : -1);
            return sum + (difference > 0 ? 3 : difference === 0 ? 1 : 0);
        }, 0);
        corrections.set(row.team.id, row.points - earned);
    }
    return corrections;
};

const prepare = (rows: StandingsRow[], matches: LeagueMatch[], previous: LeagueMatch[]) => {
    const ownId = rows.find((row) => isFenerbahceTeamName(row.team.name))?.team.id;
    const teamIds = [...new Set(matches.flatMap((match) => [match.home.id, match.away.id]))];
    if (!ownId || !teamIds.includes(ownId) || !previous.some((match) => match.completed)) return null;
    const played = matches.filter((match) => match.completed);
    return {
        played,
        isOwn: (match: LeagueMatch) => match.home.id === ownId || match.away.id === ownId,
        previous,
        shared: { teamIds, ownId, corrections: getCorrections(rows, played) }
    };
};

/** Null when there is nothing to count from, or when the caller has left. */
export const calculateTitleChances = async (
    rows: StandingsRow[],
    matches: LeagueMatch[],
    previous: LeagueMatch[],
    isCancelled: () => boolean = () => false,
    runs = RUNS
): Promise<TitleChances | null> => {
    const setup = prepare(rows, matches, previous);
    if (!setup) return null;
    const { played, isOwn, shared } = setup;
    const pending = getPendingMatches(matches);
    const nextMatch = pending.find((match) => isOwn(match) && !match.postponed) ?? null;
    const counts = await simulate({ ...shared, model: buildModel(played, previous, shared.teamIds), played, pending, runs, nextId: nextMatch?.id, mutualBreaksTies: true, isCancelled });
    if (!counts) return null;

    const [loss, draw, win] = counts.byResult.map((result, index) => toPair(result, counts.reachByResult[index]));
    return {
        now: toPair(counts.places, counts.reach),
        places: toPlaces(counts.places, counts.reach),
        next: nextMatch && { match: nextMatch, isHome: nextMatch.home.id === shared.ownId, win, draw, loss },
        points: (shared.corrections.get(shared.ownId) ?? 0) + played.filter(isOwn).reduce((sum, match) => {
            const difference = (match.homeGoals! - match.awayGoals!) * (match.home.id === shared.ownId ? 1 : -1);
            return sum + (difference > 0 ? 3 : difference === 0 ? 1 : 0);
        }, 0),
        ownRemaining: pending.filter(isOwn).length,
        remaining: pending.length,
        enough: counts.reach?.[0] === 0 ? listEnoughForTitle(counts.byPoints, runs) : []
    };
};

/** Title chance after each of Fenerbahçe's league matches; the last one is today's number. */
export const calculateTitleHistory = async (
    rows: StandingsRow[],
    matches: LeagueMatch[],
    previous: LeagueMatch[],
    today: number,
    isCancelled: () => boolean = () => false,
    runs = HISTORY_RUNS
): Promise<number[] | null> => {
    const setup = prepare(rows, matches, previous);
    if (!setup) return null;
    const { played, isOwn, shared } = setup;
    const done = new Set<string>();
    const stops: Array<Set<string>> = [];
    for (const week of groupByWeek(played)) {
        week.forEach((match) => done.add(match.id));
        if (week.some(isOwn)) stops.push(new Set(done));
    }
    const history: number[] = [];
    for (const stop of stops.slice(0, -1)) {
        const playedThen = played.filter((match) => stop.has(match.id));
        const past = await simulate({
            ...shared,
            model: buildModel(playedThen, previous, shared.teamIds),
            played: playedThen,
            pending: matches.filter((match) => !stop.has(match.id)),
            runs,
            mutualBreaksTies: true,
            isCancelled
        });
        if (!past) return null;
        history.push(toPlaces(past.places, past.reach)[0]);
    }
    return stops.length > 0 ? [...history, today] : [];
};

/** %7, and never a flat zero or hundred for something that can still go the other way. */
export const formatChance = (chance: number): string => {
    if (chance > 0 && chance < 0.01) return '<%1';
    if (chance > 0.99 && chance < 1) return '>%99';
    return `%${Math.round(chance * 100)}`;
};
