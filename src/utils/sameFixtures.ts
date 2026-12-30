import { pointsOf, type LeagueResult } from '../services/api/points-race';

export interface FixturePair {
    now: LeagueResult;
    before: LeagueResult;
    /** Points more or less than in the earlier match. */
    change: number;
}

const keyOf = ({ opponentId, isHome }: LeagueResult) => `${opponentId}:${isHome}`;

/** Matches played in both seasons against the same club on the same side, newest first. */
export const pairFixtures = (now: LeagueResult[], before: LeagueResult[]): FixturePair[] => {
    const earlier = new Map(before.map((result) => [keyOf(result), result]));
    return now.flatMap((result) => {
        const match = earlier.get(keyOf(result));
        if (!match) return [];
        return [{ now: result, before: match, change: pointsOf(result.own, result.other) - pointsOf(match.own, match.other) }];
    }).reverse();
};

export const comparePoints = (pairs: FixturePair[]): { now: number; before: number } => pairs.reduce((total, pair) => ({
    now: total.now + pointsOf(pair.now.own, pair.now.other),
    before: total.before + pointsOf(pair.before.own, pair.before.other)
}), { now: 0, before: 0 });
