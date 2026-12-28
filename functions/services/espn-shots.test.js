import { describe, expect, it } from 'vitest';
import { extractShotsFromSummary } from './espn-shots.js';

const play = (id, type, extra = {}) => ({
    play: {
        id,
        type: { type },
        clock: { displayValue: "25'" },
        period: { number: 1 },
        team: { displayName: 'Fenerbahce' },
        participants: [{ athlete: { displayName: 'Mason Greenwood' } }],
        fieldPositionX: 88.1,
        fieldPositionY: 68.5,
        fieldPosition2X: 97.8,
        fieldPosition2Y: 52.5,
        ...extra
    }
});

const summary = (...commentary) => ({
    commentary,
    header: { competitions: [{ competitors: [
        { team: { id: '436', displayName: 'Fenerbahce' } },
        { team: { id: '364', displayName: 'Liverpool' } }
    ] }] }
});

describe('extractShotsFromSummary', () => {
    it('keeps shots with their team, player, result and position', () => {
        expect(extractShotsFromSummary(summary(play('1', 'shot-on-target')))).toEqual([{
            clock: "25'", team: '436', player: 'Mason Greenwood', result: 'saved', x: 88.1, y: 68.5, endX: 97.8, endY: 52.5
        }]);
    });

    it('reads every kind of goal, miss and penalty', () => {
        const types = ['goal', 'goal---header', 'goal---free-kick', 'penalty---scored', 'penalty---saved', 'penalty---missed', 'shot-blocked', 'shot-hit-woodwork', 'shot-off-target'];
        const shots = extractShotsFromSummary(summary(...types.map((type, index) => play(String(index), type))));
        expect(shots.map((shot) => shot.result)).toEqual(['goal', 'goal', 'goal', 'goal', 'saved', 'off', 'blocked', 'post', 'off']);
        expect(shots.filter((shot) => shot.isPenalty)).toHaveLength(3);
    });

    it('skips other plays, repeats, shootout kicks and shots without a position', () => {
        expect(extractShotsFromSummary(summary(
            play('1', 'shot-on-target'),
            play('1', 'shot-on-target'),
            play('2', 'foul'),
            play('3', 'own-goal'),
            play('4', 'penalty---scored', { period: { number: 5 } }),
            play('5', 'goal', { fieldPositionX: 0, fieldPositionY: 0 }),
            play('6', 'goal', { fieldPositionX: undefined }),
            { text: 'Kickoff' }
        ))).toHaveLength(1);
    });

    it('returns null when the match has no positions', () => {
        expect(extractShotsFromSummary(summary(play('1', 'goal', { fieldPositionX: null, fieldPositionY: null })))).toBeNull();
        expect(extractShotsFromSummary({})).toBeNull();
        expect(extractShotsFromSummary(null)).toBeNull();
    });

    it('tells how a goal was scored only when asked', () => {
        const goal = (id, type, text) => ({ ...play(id, type), text });
        const match = summary(
            goal('1', 'goal', 'Goal! Archie Brown left footed shot.'),
            goal('2', 'goal---header', 'Goal! Vedat Muriqi header from very close range.'),
            goal('3', 'goal---free-kick', 'Goal! Mason Greenwood from a free kick with a right footed shot.'),
            goal('4', 'shot-on-target', 'right footed shot saved')
        );
        expect(extractShotsFromSummary(match, { withGoalDetails: true }).map(({ body, isFreeKick }) => [body, isFreeKick])).toEqual([
            ['left', undefined], ['head', undefined], ['right', true], [undefined, undefined]
        ]);
        expect(extractShotsFromSummary(match).some((shot) => 'body' in shot)).toBe(false);
    });
});
