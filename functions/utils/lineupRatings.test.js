import { describe, expect, it } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { applyLineupRatings, carryLineupRatings, ratingsFromBallot } = require('./lineupRatings');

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

describe('carryLineupRatings', () => {
    it('keeps saved ratings when the lineup is refreshed', () => {
        const saved = { home: null, away: { starters: [{ name: 'A', jersey: '9', rating: 7.4 }], bench: [{ name: 'B', jersey: '20', rating: 6.8 }] } };
        const fresh = {
            home: { starters: [{ name: 'X', jersey: '9', formationPlace: 9 }], bench: [] },
            away: { starters: [{ name: 'A', jersey: '9', formationPlace: 9 }], bench: [{ name: 'B', jersey: '20' }, { name: 'C', jersey: '4' }] }
        };
        const merged = carryLineupRatings(saved, fresh);

        expect(merged.away.starters[0]).toEqual({ name: 'A', jersey: '9', formationPlace: 9, rating: 7.4 });
        expect(merged.away.bench.map((player) => player.rating)).toEqual([6.8, undefined]);
        expect(merged.home.starters[0].rating).toBeUndefined();
        expect(carryLineupRatings(null, fresh)).toBe(fresh);
    });
});
