import { describe, expect, it } from 'vitest';
import { isClaimConfirmed, readLiveClaim } from './liveClaims.js';

const MINUTE = 60 * 1000;
const running = { matchState: 'in', knownState: 'in', score: { home: '1', away: '1' }, knownScore: { home: '1', away: '1' }, isFinal: false };

describe('answers that need a second look', () => {
    it.each([
        ['nothing changed', {}, null],
        ['a goal', { score: { home: '2', away: '1' } }, null],
        ['the first answer of the evening', { knownState: undefined, knownScore: null }, null],
        ['a lower score', { score: { home: '0', away: '1' } }, 'in 0-1'],
        ['back to before kickoff', { matchState: 'pre' }, 'pre 1-1'],
        ['full time', { matchState: 'post' }, 'post 1-1'],
        ['the minutes after full time', { matchState: 'post', isFinal: true }, null],
        ['a goal taken back after full time', { matchState: 'post', isFinal: true, score: { home: '1', away: '0' } }, 'post 1-0'],
        ['a finished match that goes on', { isFinal: true }, 'resumed']
    ])('%s', (_label, change, claim) => {
        expect(readLiveClaim({ ...running, ...change })).toBe(claim);
    });

    it('believes the same answer the second time, but no final whistle before one is possible', () => {
        const at = (minute, savedClaim, matchState = 'post') => isClaimConfirmed({
            claim: 'a', savedClaim, matchState, kickoffMs: 0, now: minute * MINUTE
        });
        expect(at(110, null)).toBe(false);
        expect(at(110, 'a')).toBe(true);
        expect(at(110, 'b')).toBe(false);
        expect(at(90, 'a')).toBe(false);
        expect(at(90, 'a', 'in')).toBe(true);
    });
});
