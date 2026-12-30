import type { LeagueMatch } from '../types';
import { buildEuropeModel } from './europeChances';
import { buildModel, type Model } from './titleChances';
import { FENERBAHCE_ESPN_ID } from './uefaTies';

export type MatchVenue = 'home' | 'away' | 'neutral';

export interface MatchChances {
    win: number;
    draw: number;
    loss: number;
}

const MAX_GOALS = 12;
/** Tested on past matches. In the Conference League the counted chances said no more than fixed ones. */
const TESTED_LEAGUES = new Set(['tur.1', 'uefa.champions', 'uefa.europa']);

/** Poisson chances of 0, 1, 2... goals. */
const goalShares = (expected: number): number[] => {
    const shares = [Math.exp(-expected)];
    for (let goals = 1; goals <= MAX_GOALS; goals += 1) shares.push(shares[goals - 1] * expected / goals);
    return shares;
};

export const countMatchChances = (model: Model, opponentId: string, venue: MatchVenue): MatchChances | null => {
    const own = model.strengths.get(FENERBAHCE_ESPN_ID);
    const opponent = model.strengths.get(opponentId);
    if (!own || !opponent) return null;
    const edge = venue === 'home' ? model.homeEdge : venue === 'away' ? 1 / model.homeEdge : 1;
    const scored = goalShares(model.goals * edge * own.attack * opponent.defence);
    const conceded = goalShares(model.goals / edge * opponent.attack * own.defence);
    const chances = { win: 0, draw: 0, loss: 0 };
    scored.forEach((ownShare, ownGoals) => conceded.forEach((otherShare, otherGoals) => {
        chances[ownGoals > otherGoals ? 'win' : ownGoals === otherGoals ? 'draw' : 'loss'] += ownShare * otherShare;
    }));
    const total = chances.win + chances.draw + chances.loss;
    return { win: chances.win / total, draw: chances.draw / total, loss: chances.loss / total };
};

/** The next match over 90 minutes, from the goals of this season and the last. Null without both clubs in the competition. */
export const calculateMatchChances = (
    slug: string,
    matches: LeagueMatch[],
    previous: LeagueMatch[],
    opponentId: string,
    venue: MatchVenue
): MatchChances | null => {
    if (!TESTED_LEAGUES.has(slug)) return null;
    const teamIds = [...new Set(matches.flatMap((match) => [match.home.id, match.away.id]))];
    const played = matches.filter((match) => match.completed);
    const last = previous.filter((match) => match.completed);
    if (last.length === 0 || !teamIds.includes(opponentId)) return null;
    const model = slug === 'tur.1' ? buildModel(played, last, teamIds) : buildEuropeModel(played, last, teamIds);
    return countMatchChances(model, opponentId, venue);
};

/** Whole percentages that always add up to 100. */
export const toWholePercentages = ({ win, draw, loss }: MatchChances): [number, number, number] => {
    const exact = [win, draw, loss].map((share) => share * 100);
    const whole = exact.map(Math.floor);
    const order = [0, 1, 2].sort((left, right) => (exact[right] - whole[right]) - (exact[left] - whole[left]));
    const missing = 100 - whole.reduce((sum, value) => sum + value, 0);
    for (let index = 0; index < missing; index += 1) whole[order[index]] += 1;
    return [whole[0], whole[1], whole[2]];
};
