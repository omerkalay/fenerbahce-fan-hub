import { describe, expect, it } from 'vitest';
import { isPossibleOrder, readEspnShootout } from './shootout.js';

const team = (id, kicks) => ({ id, shots: kicks.map(([shotId, player, didScore], index) => ({ id: String(shotId), player, didScore, shotNumber: index + 1 })) });
const home = { team: { id: '257' }, shootoutScore: 3 };
const away = { team: { id: '436' }, shootoutScore: 2 };

describe('penalty shootout', () => {
    // Rangers - Fenerbahçe, 13 March 2025: ESPN's numbers put every miss first.
    const summaryJson = { shootout: [
        team('436', [[80, 'Tadic', false], [86, 'Fred', false], [88, 'Yandas', false], [82, 'Dzeko', true], [84, 'Djiku', true]]),
        team('257', [[85, 'Hagi', false], [81, 'Tavernier', true], [83, 'Cerny', true], [87, 'Lawrence', true]])
    ] };

    it('puts the kicks into an order that can have happened', () => {
        const shootout = readEspnShootout({ summaryJson, home, away });
        expect(shootout).toMatchObject({ home: 3, away: 2 });
        expect(shootout.kicks.map(({ player }) => player)).toEqual(['Tadic', 'Tavernier', 'Dzeko', 'Cerny', 'Djiku', 'Hagi', 'Fred', 'Lawrence', 'Yandas']);
        expect(shootout.kicks[0]).toEqual({ side: 'away', player: 'Tadic', scored: false });
    });

    it('is empty for a match without one', () => {
        expect(readEspnShootout({ summaryJson: {}, home: { team: { id: '1' } }, away: { team: { id: '2' } } })).toBeNull();
        expect(readEspnShootout({ home: { shootoutScore: 0 }, away: { shootoutScore: 0 } })).toBeNull();
    });

    it('allows sudden death but no kick after the end', () => {
        const kicks = (text) => [...text].map((mark, index) => ({ side: index % 2 ? 'away' : 'home', scored: mark === '+' }));
        expect(isPossibleOrder(kicks('+++++++++++-'))).toBe(true);
        expect(isPossibleOrder(kicks('+++++++++++-+'))).toBe(false);
        expect(isPossibleOrder(kicks('+-+-+-+'))).toBe(false);
    });
});
