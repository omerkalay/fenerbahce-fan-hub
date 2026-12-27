import type { ShareReaction } from '../types';

/** The three always on show keep the short ids they were first stored under. */
export const DEFAULT_REACTIONS: Array<{ id: ShareReaction; emoji: string; label: string }> = [
    { id: 'laugh', emoji: '😂', label: 'Güldüm' },
    { id: 'fire', emoji: '🔥', label: 'Ateş' },
    { id: 'heart', emoji: '💛', label: 'Sevdim' }
];

export const PICKER_EMOJIS = [
    '😂', '🔥', '💛', '💙', '👏', '😍', '🥳', '💪', '😎', '🤩', '😅', '🙏', '😭', '😡', '🤯', '😱',
    '🤔', '🙄', '😴', '🤦', '👍', '👎', '👀', '💯', '⚽', '🥅', '🏆', '🎯', '🐤', '🤝', '🎉', '🚀'
];

const PART = '\\p{Extended_Pictographic}(?:\\uFE0F|\\p{Emoji_Modifier})?';
const EMOJI = new RegExp(`\\p{Regional_Indicator}{2}|${PART}(?:\\u200D${PART})*`, 'gu');

/** The last emoji in a typed text, or null; the server has the final say. */
export const findEmoji = (text: string): string | null => text.match(EMOJI)?.pop() ?? null;

export const toReactionId = (emoji: string): ShareReaction => (
    DEFAULT_REACTIONS.find((reaction) => reaction.emoji === emoji)?.id ?? emoji
);

export const toReactionEmoji = (id: ShareReaction): string => (
    DEFAULT_REACTIONS.find((reaction) => reaction.id === id)?.emoji ?? id
);

/** The ready-made three first, then what else fans chose, the fan's own pick leading. */
export const listReactions = (
    counts: Record<ShareReaction, number>,
    own: ShareReaction | null
): Array<{ id: ShareReaction; emoji: string; label: string; count: number }> => {
    const isDefault = (id: string) => DEFAULT_REACTIONS.some((reaction) => reaction.id === id);
    const others = Object.keys(counts)
        .filter((id) => counts[id] > 0 && !isDefault(id))
        .sort((left, right) => Number(right === own) - Number(left === own) || counts[right] - counts[left])
        .map((id) => ({ id, emoji: id, label: `${id} tepkisi` }));
    return [...DEFAULT_REACTIONS, ...others].map((reaction) => ({ ...reaction, count: counts[reaction.id] || 0 }));
};
