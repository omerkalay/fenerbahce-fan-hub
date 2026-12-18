import { describe, expect, it } from 'vitest';
import { buildMotmBallot, isMotmOpen, MOTM_VOTING_WINDOW_MS } from './manOfTheMatch.js';

const player = (name, jersey) => ({ name, jersey: String(jersey), position: 'M' });

const finalMatch = (overrides = {}) => ({
    matchId: '700001',
    matchState: 'post',
    startTimestamp: 1_800_000_000,
    finalizedAt: 1_800_000_000_000 + 2 * 60 * 60 * 1000,
    homeTeam: { id: '3001', name: 'Kasımpaşa', score: '1' },
    awayTeam: { id: '436', name: 'Fenerbahçe', score: '3' },
    events: [
        { player: 'Striker Nine', team: '436', isGoal: true, assist: 'Winger Seven' },
        { player: 'Striker Nine', team: '436', isGoal: true },
        { player: 'Sub Twenty', team: '436', isGoal: true, assist: 'Striker Nine' },
        { player: 'Back Four', team: '436', isYellowCard: true },
        { player: 'Home Ten', team: '3001', isGoal: true },
        { player: 'Back Four', team: '436', isGoal: true, isOwnGoal: true }
    ],
    lineups: {
        home: { teamName: 'Kasımpaşa', starters: [player('Home Ten', 10)], bench: [], substitutions: [] },
        away: {
            teamName: 'Fenerbahçe',
            starters: [player('Keeper One', 1), player('Back Four', 4), player('Winger Seven', 7), player('Striker Nine', 9), player('Mid Eight', 8)],
            bench: [player('Sub Twenty', 20), player('Unused Thirty', 30)],
            substitutions: [{ minute: "70'", playerIn: 'Sub Twenty', playerOut: 'Mid Eight' }]
        }
    },
    ...overrides
});

describe('man of the match ballot', () => {
    it('lists only Fenerbahçe players who took the field', () => {
        const ballot = buildMotmBallot(finalMatch());
        expect(ballot.candidates.map((candidate) => candidate.key)).toEqual(['1', '4', '7', '9', '8', '20']);
        expect(ballot.opponentName).toBe('Kasımpaşa');
        expect(ballot.fenerbahceIsHome).toBe(false);
        expect(ballot.score).toEqual({ fenerbahce: '3', opponent: '1' });
    });

    it('counts goals, assists and cards from the match, ignoring own goals', () => {
        const byKey = Object.fromEntries(buildMotmBallot(finalMatch()).candidates.map((c) => [c.key, c]));
        expect(byKey['9']).toMatchObject({ goals: 2, assists: 1 });
        expect(byKey['7']).toMatchObject({ goals: 0, assists: 1 });
        expect(byKey['4']).toMatchObject({ goals: 0, yellowCards: 1 });
    });

    it('features the four best-rated players when ratings exist', () => {
        const ratings = new Map([['1', 6.9], ['4', 7.4], ['7', 8.1], ['9', 8.8], ['8', 6.5], ['20', 7.6]]);
        const ballot = buildMotmBallot(finalMatch(), { ratings });
        expect(ballot.featuredKeys).toEqual(['9', '7', '20', '4']);
        expect(ballot.featuredBy).toBe('rating');
    });

    it('falls back to goal and assist contributors without ratings', () => {
        const ballot = buildMotmBallot(finalMatch());
        expect(ballot.featuredKeys).toEqual(['9', '20', '7']);
        expect(ballot.featuredBy).toBe('contributions');
    });

    it('opens at full time and closes 24 hours after kickoff', () => {
        const ballot = buildMotmBallot(finalMatch());
        expect(ballot.closesAt).toBe(1_800_000_000_000 + MOTM_VOTING_WINDOW_MS);
        expect(isMotmOpen(ballot, ballot.opensAt - 1)).toBe(false);
        expect(isMotmOpen(ballot, ballot.opensAt)).toBe(true);
        expect(isMotmOpen(ballot, ballot.closesAt)).toBe(false);
    });

    it('creates no ballot before full time or without a Fenerbahçe lineup', () => {
        expect(buildMotmBallot(finalMatch({ matchState: 'in' }))).toBeNull();
        expect(buildMotmBallot(finalMatch({ lineups: null }))).toBeNull();
    });
});

describe('man of the match winner', () => {
    const ballot = {
        candidates: [
            { key: '9', name: 'Striker Nine', rating: 8.1 },
            { key: '7', name: 'Winger Seven', rating: 8.4 },
            { key: '1', name: 'Keeper One' }
        ]
    };

    it('picks the most-voted player', async () => {
        const { selectMotmWinner } = await import('./manOfTheMatch.js');
        expect(selectMotmWinner(ballot, { 9: 5, 7: 3 })).toMatchObject({ candidate: { key: '9' }, votes: 5, totalVotes: 8 });
    });

    it('breaks a tie with the higher rating', async () => {
        const { selectMotmWinner } = await import('./manOfTheMatch.js');
        expect(selectMotmWinner(ballot, { 9: 4, 7: 4 }).candidate.key).toBe('7');
    });

    it('names no winner without votes', async () => {
        const { selectMotmWinner } = await import('./manOfTheMatch.js');
        expect(selectMotmWinner(ballot, {})).toBeNull();
    });

    it('builds stable award keys from Turkish names', async () => {
        const { toAwardKey } = await import('./manOfTheMatch.js');
        expect(toAwardKey('Kerem Aktürkoğlu')).toBe('kerem-akturkoglu');
        expect(toAwardKey('İsmail Yüksek')).toBe('ismail-yuksek');
    });
});
