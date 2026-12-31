import { describe, expect, it } from 'vitest';
import { keepKnownEvents } from './liveEvents.js';

const goal = { isGoal: true, player: 'A' };
const card = { isYellowCard: true, player: 'B' };
const change = { isSubstitution: true, player: 'C' };
const previous = { homeTeam: { score: '1' }, awayTeam: { score: '0' }, events: [goal, card, change] };
const score = { home: '1', away: '0' };

describe('gaps in the event list', () => {
    it('keeps the last list when a goal went missing but the score did not change', () => {
        expect(keepKnownEvents({ events: [card], previous, score, hasSummary: true })).toEqual(previous.events);
    });

    it('drops the goal when the score went down', () => {
        expect(keepKnownEvents({ events: [card], previous, score: { home: '0', away: '0' }, hasSummary: true })).toEqual([card]);
    });

    it('keeps the substitutions while the summary does not load', () => {
        expect(keepKnownEvents({ events: [goal, card], previous, score, hasSummary: false })).toEqual([goal, card, change]);
        expect(keepKnownEvents({ events: [goal, card], previous, score, hasSummary: true })).toEqual([goal, card]);
        expect(keepKnownEvents({ events: [goal], previous: null, score, hasSummary: false })).toEqual([goal]);
    });
});
