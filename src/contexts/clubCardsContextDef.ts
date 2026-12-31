import { createContext, useContext } from 'react';
import type { OpponentRecord } from '../types';

export type ClubCard =
    /** The date of our match against the club, when it was opened from one. */
    | { kind: 'team'; teamId: string; matchDate?: number }
    /** Matches from SofaScore have no ESPN ids, so the match against us tells who the club is. */
    | { kind: 'opponent'; matchDate: number; name: string }
    /** Every match we played against the club. */
    | { kind: 'meetings'; opponent: OpponentRecord }
    | { kind: 'squad'; teamId: string; teamName: string; leagueSlug: string }
    /** Without an ESPN id the player is looked up by name in the club's squad. */
    | { kind: 'player'; teamId: string; name: string; playerId?: string; photo?: string | null };

export type OpenClubCard = (card: ClubCard) => void;

/** Null where the cards are not available, such as previews. */
export const ClubCardsContext = createContext<OpenClubCard | null>(null);

export const useClubCards = (): OpenClubCard | null => useContext(ClubCardsContext);
