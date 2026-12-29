import { describe, expect, it } from 'vitest';
import { describeLiveClock } from './liveTeam';

describe('describeLiveClock', () => {
    it.each([
        [{ displayClock: "68'", statusDetail: 'Second Half' }, "68'"],
        [{ displayClock: 'HT', statusDetail: 'Halftime' }, 'Devre Arası'],
        [{ displayClock: "90'", statusDetail: 'Extra Time Break' }, 'Uzatma Arası'],
        [{ displayClock: "95'", statusDetail: 'Extra Time' }, "95'"],
        [{ displayClock: "120'", statusDetail: 'Penalties' }, 'Penaltılar'],
        [{ displayClock: "120'", statusDetail: 'Penalties', shootout: { home: 1, away: 3 } }, 'Penaltılar 1-3'],
    ])('writes %o as %s', (live, expected) => {
        expect(describeLiveClock(live)).toBe(expected);
    });
});
