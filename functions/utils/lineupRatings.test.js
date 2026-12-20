import { describe, expect, it } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { applyLineupRatings, ratingsFromBallot } = require('./lineupRatings');

describe('applyLineupRatings', () => {
    it('adds ratings by shirt number to one side only', () => {
        const lineups = {
            home: { starters: [{ name: 'A', jersey: '9' }, { name: 'B', jersey: '7' }], bench: [{ name: 'C', jersey: '20' }] },
            away: { starters: [{ name: 'X', jersey: '9' }], bench: [] }
        };
        const ratings = ratingsFromBallot({ candidates: [{ key: '9', rating: 8.04 }, { key: '20', rating: 6.9 }, { key: '7' }] });
        const rated = applyLineupRatings(lineups, 'home', ratings);

        expect(rated.home.starters[0].rating).toBe(8);
        expect(rated.home.starters[1].rating).toBeUndefined();
        expect(rated.home.bench[0].rating).toBe(6.9);
        expect(rated.away.starters[0].rating).toBeUndefined();
        expect(applyLineupRatings(lineups, 'home', new Map())).toBe(lineups);
    });
});
