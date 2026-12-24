import { describe, expect, it } from 'vitest';
import source from '../../functions/services/matchReactions.js?raw';
import type { LiveMatchData, MatchData } from '../types';
import { areReactionsOpen, listReactionRows, REACTION_EMOJIS, REACTION_PHRASES } from './matchReactions';

const KICKOFF = 1_800_000_000_000;
const MINUTE = 60_000;
const match = { id: 77, startTimestamp: KICKOFF / 1000 } as MatchData;

describe('match reactions', () => {
    it('offers exactly the keys the backend accepts', () => {
        const accepted = [...source.match(/MATCH_REACTION_KEYS = new Set\(\[([\s\S]*?)\]\)/)![1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]);
        expect([...REACTION_PHRASES, ...REACTION_EMOJIS].map(({ key }) => key).sort()).toEqual(accepted.sort());
    });

    it('is open only around a match that is being played', () => {
        const ended = { matchState: 'post', finalizedAt: KICKOFF + 115 * MINUTE } as LiveMatchData;
        expect(areReactionsOpen(match, 'in', null, KICKOFF - 1)).toBe(false);
        expect(areReactionsOpen(match, 'checking', null, KICKOFF + MINUTE)).toBe(false);
        expect(areReactionsOpen(match, 'in', null, KICKOFF + MINUTE)).toBe(true);
        expect(areReactionsOpen(match, 'post', ended, KICKOFF + 129 * MINUTE)).toBe(true);
        expect(areReactionsOpen(match, 'post', ended, KICKOFF + 130 * MINUTE)).toBe(false);
        expect(areReactionsOpen(match, 'unsupported', null, KICKOFF + 149 * MINUTE)).toBe(true);
        expect(areReactionsOpen(match, 'unsupported', null, KICKOFF + 150 * MINUTE)).toBe(false);
    });

    it('lists the newest first and skips unknown keys', () => {
        const rows = listReactionRows({
            a: { reaction: 'goal', name: 'A', at: 1 },
            b: { reaction: 'later-version', name: 'B', at: 2 },
            c: { reaction: 'emoji-clap', name: 'C', at: 3 }
        });
        expect(rows.map(({ id, text }) => [id, text])).toEqual([['c', '👏'], ['a', 'Gooool!']]);
    });
});
