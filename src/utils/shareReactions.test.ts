import { describe, expect, it } from 'vitest';
import { findEmoji, listReactions, toReactionId } from './shareReactions';

describe('share reactions', () => {
    it('finds the typed emoji as a whole', () => {
        expect(findEmoji('gol ⚽')).toBe('⚽');
        expect(findEmoji('👍🏽')).toBe('👍🏽');
        expect(findEmoji('😀👨‍👩‍👧')).toBe('👨‍👩‍👧');
        expect(findEmoji('🇹🇷')).toBe('🇹🇷');
        expect(findEmoji('❤️')).toBe('❤️');
        expect(findEmoji('fener 1907 #')).toBeNull();
    });

    it('counts a picked ready-made emoji with its button', () => {
        expect(toReactionId('🔥')).toBe('fire');
        expect(toReactionId('🦁')).toBe('🦁');
    });

    it('lists the ready-made ones, then the own pick, then the most used', () => {
        const listed = listReactions({ fire: 2, '👏': 5, '🦁': 1, '😡': 0 }, '🦁');
        expect(listed.map(({ emoji, count }) => `${emoji}${count}`)).toEqual(['😂0', '🔥2', '💛0', '🦁1', '👏5']);
    });
});
