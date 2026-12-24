import type { LiveMatchData, LiveMatchState, MatchData, MatchReactionItem } from '../types';

export interface MatchReactionOption {
    key: string;
    text: string;
}

// The keys mirror MATCH_REACTION_KEYS in functions/services/matchReactions.js.
export const REACTION_PHRASES: MatchReactionOption[] = [
    { key: 'goal', text: 'Gooool!' },
    { key: 'come-on', text: 'Haydi Fener!' },
    { key: 'referee', text: 'Hakem ne yapıyor?' },
    { key: 'change', text: 'Hoca değişiklik yap' },
    { key: 'missed', text: 'Bu kaçar mı?' },
    { key: 'penalty', text: 'Penaltı!' },
    { key: 'push', text: 'Bastır!' },
    { key: 'great-save', text: 'Ne kurtardı!' },
    { key: 'calm', text: 'Sakin olalım' },
    { key: 'offside', text: 'Ofsayt!' },
    { key: 'hold', text: 'Topu tutalım' },
    { key: 'end-it', text: 'Bitir artık hocam' }
];

export const REACTION_EMOJIS: Array<MatchReactionOption & { label: string }> = [
    { key: 'emoji-love', text: '💛💙', label: 'Sarı lacivert kalp' },
    { key: 'emoji-clap', text: '👏', label: 'Alkış' },
    { key: 'emoji-fire', text: '🔥', label: 'Ateş' },
    { key: 'emoji-laugh', text: '😂', label: 'Gülme' },
    { key: 'emoji-shock', text: '😱', label: 'Şaşkınlık' },
    { key: 'emoji-angry', text: '😡', label: 'Kızgınlık' }
];

const REACTION_TEXTS = new Map([...REACTION_PHRASES, ...REACTION_EMOJIS].map(({ key, text }) => [key, text]));
const EMOJI_KEYS = new Set(REACTION_EMOJIS.map(({ key }) => key));

const MAX_MATCH_MS = 3 * 60 * 60 * 1000;
const UNTRACKED_MATCH_MS = 150 * 60 * 1000;
const POST_MATCH_MS = 15 * 60 * 1000;

/** The backend enforces the same window: kickoff until 15 minutes after the final whistle. */
export const areReactionsOpen = (
    match: MatchData | null,
    state: LiveMatchState,
    data: LiveMatchData | null,
    now: number
): boolean => {
    const kickoffAt = Number(match?.startTimestamp) * 1000;
    if (!(kickoffAt > 0) || now < kickoffAt || now >= kickoffAt + MAX_MATCH_MS) return false;
    if (state === 'in') return true;
    // Cup matches have no live feed, so only the clock can close them.
    if (state === 'unsupported') return now < kickoffAt + UNTRACKED_MATCH_MS;
    const finishedAt = Number(data?.finalizedAt ?? data?.postMarkedAt);
    return state === 'post' && now < finishedAt + POST_MATCH_MS;
};

export interface MatchReactionRow extends MatchReactionItem {
    id: string;
    text: string;
    isEmoji: boolean;
}

/** Newest first. Keys this version does not know are left out. */
export const listReactionRows = (value: unknown): MatchReactionRow[] => (
    Object.entries((value && typeof value === 'object' ? value : {}) as Record<string, MatchReactionItem>)
        .filter(([, item]) => REACTION_TEXTS.has(item?.reaction))
        .map(([id, item]) => ({
            ...item,
            id,
            text: REACTION_TEXTS.get(item.reaction)!,
            isEmoji: EMOJI_KEYS.has(item.reaction)
        }))
        .sort((left, right) => right.at - left.at)
);
