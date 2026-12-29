import { describe, expect, it } from 'vitest';
import type { MatchEvent } from '../types';
import { listScorerLines, mergeScorerLines } from './matchScorers';

const goal = (clock: string, player: string, extra: Partial<MatchEvent> = {}): MatchEvent => ({ clock, player, team: '436', type: 'Goal', isGoal: true, ...extra });
const events: MatchEvent[] = [
    goal("12'", 'Dorgeles Nene', { assist: 'İrfan Can Kahveci' }),
    { clock: "40'", player: 'Milan Škriniar', team: '436', type: 'Red Card', isRedCard: true },
    goal("55'", 'Dorgeles Nene', { isPenalty: true }),
    goal("60'", 'Rakip Oyuncu', { team: '997' })
];

describe('scorer lines', () => {
    const lines = listScorerLines(events, '436', 'Fenerbahçe');

    it('gives every goal and red card its own line in match order, with the assist when known', () => {
        expect(lines.map(({ name, minute, assist, isRedCard }) => [name, minute, assist, isRedCard])).toEqual([
            ['Nene', "12'", 'Kahveci', false],
            ['Škriniar', "40'", null, true],
            ['Nene', "55' (P)", null, false]
        ]);
    });

    it('joins the goals of a player for small lists', () => {
        expect(mergeScorerLines(lines).map(({ name, minute }) => `${name} ${minute}`)).toEqual(["Nene 12', 55' (P)", "Škriniar 40'"]);
    });
});
