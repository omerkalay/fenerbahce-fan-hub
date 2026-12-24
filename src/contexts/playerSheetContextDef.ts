import { createContext, useContext } from 'react';

export interface PlayerSheetTarget {
    name: string;
    /** SofaScore squad id, when the caller knows it. */
    playerId?: number;
    seasonStartYear?: number;
}

export type OpenPlayerSheet = (target: PlayerSheetTarget) => void;

/** Null where player pages are not available, such as previews. */
export const PlayerSheetContext = createContext<OpenPlayerSheet | null>(null);

export const usePlayerSheet = (): OpenPlayerSheet | null => useContext(PlayerSheetContext);
