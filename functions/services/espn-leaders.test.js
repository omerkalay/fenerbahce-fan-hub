import { describe, expect, it } from 'vitest';
import { extractLeadersFromSummary } from './espn-leaders.js';

const player = (displayName, stats) => ({
    athlete: { displayName },
    stats: Object.entries(stats).map(([name, value]) => ({ name, value }))
});

const summary = (home, away) => ({
    rosters: [
        { team: { id: '997' }, roster: away },
        { team: { id: '436' }, roster: home }
    ]
});

describe('extractLeadersFromSummary', () => {
    it('names the leading player of each side and matches teams by id', () => {
        expect(extractLeadersFromSummary(summary(
            [player('Ederson', { saves: 2 }), player('Mason Greenwood', { totalShots: 4, shotsOnTarget: 3 })],
            [player('André Onana', { saves: 4 }), player('Ernest Muçi', { totalShots: 2 })]
        ), 436, 997)).toEqual([
            { stat: 'totalShots', home: { name: 'Mason Greenwood', value: 4 }, away: { name: 'Ernest Muçi', value: 2 } },
            { stat: 'shotsOnTarget', home: { name: 'Mason Greenwood', value: 3 }, away: null },
            { stat: 'saves', home: { name: 'Ederson', value: 2 }, away: { name: 'André Onana', value: 4 } }
        ]);
    });

    it('counts players who share the lead and puts the more dangerous one first', () => {
        const [shots, , assists] = extractLeadersFromSummary(summary([
            player('Fred', { totalShots: 3, goalAssists: 1 }),
            player('Vedat Muriqi', { totalShots: 3, shotsOnTarget: 1, totalGoals: 1, goalAssists: 1 }),
            player('Talisca', { totalShots: 3, shotsOnTarget: 2, goalAssists: 1 })
        ], []), '436', '997');
        expect(shots.home).toEqual({ name: 'Vedat Muriqi', value: 3, others: 2 });
        expect(assists).toEqual({ stat: 'goalAssists', home: { name: 'Vedat Muriqi', value: 1, others: 2 }, away: null });
    });

    it('names both players when two share the lead', () => {
        const [shots] = extractLeadersFromSummary(summary([
            player('Fred', { totalShots: 3 }),
            player('Vedat Muriqi', { totalShots: 3, totalGoals: 1 })
        ], []), '436', '997');
        expect(shots.home).toEqual({ name: 'Vedat Muriqi', value: 3, others: 1, sharedWith: 'Fred' });
    });

    it('returns null without player numbers', () => {
        expect(extractLeadersFromSummary(summary([player('Fred', { totalShots: 0 })], [player('Muçi', {})]), '436', '997')).toBeNull();
        expect(extractLeadersFromSummary({}, '436', '997')).toBeNull();
        expect(extractLeadersFromSummary(null, '436', '997')).toBeNull();
    });
});
