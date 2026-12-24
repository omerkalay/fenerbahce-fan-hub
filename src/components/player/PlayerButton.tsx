import type { ReactNode } from 'react';
import { usePlayerSheet, type PlayerSheetTarget } from '../../contexts/playerSheetContextDef';

interface PlayerButtonProps extends PlayerSheetTarget {
    className?: string;
    /** False leaves plain content, for opponents and past squads. */
    enabled?: boolean;
    children: ReactNode;
}

/** Wraps a player's name or row so that tapping it opens their page. */
const PlayerButton = ({ name, playerId, seasonStartYear, className = '', enabled = true, children }: PlayerButtonProps) => {
    const openPlayer = usePlayerSheet();
    if (!openPlayer || !enabled || !name) return <span className={className}>{children}</span>;

    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => openPlayer({ name, playerId, seasonStartYear })}
            className={`text-left transition-opacity hover:opacity-80 active:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 ${className}`}
        >
            {children}
        </button>
    );
};

export default PlayerButton;
