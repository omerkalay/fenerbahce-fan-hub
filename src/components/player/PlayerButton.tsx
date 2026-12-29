import type { ReactNode } from 'react';
import { useClubCards } from '../../contexts/clubCardsContextDef';
import { usePlayerSheet, type PlayerSheetTarget } from '../../contexts/playerSheetContextDef';
import { espnIdOf } from '../../utils/liveTeam';
import { isFenerbahce } from '../../utils/uefaTies';

interface PlayerButtonProps extends PlayerSheetTarget {
    className?: string;
    /** The player's club by ESPN id. Another club's player opens a card instead of our player page; without an id the content stays plain. */
    club?: { teamId: string | number | null | undefined; playerId?: string; photo?: string | null };
    /** False leaves plain content, for past squads. */
    enabled?: boolean;
    children: ReactNode;
}

/** Wraps a player's name or row so that tapping it opens their page. */
const PlayerButton = ({ name, playerId, seasonStartYear, club, className = '', enabled = true, children }: PlayerButtonProps) => {
    const openPlayer = usePlayerSheet();
    const openCard = useClubCards();
    const isOther = club !== undefined && !isFenerbahce(String(club.teamId ?? ''));
    const canOpen = isOther ? openCard && espnIdOf(club.teamId) : openPlayer;
    if (!canOpen || !enabled || !name) return <span className={className}>{children}</span>;

    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => (isOther
                ? openCard?.({ kind: 'player', name, teamId: String(club.teamId), playerId: club.playerId, photo: club.photo })
                : openPlayer?.({ name, playerId, seasonStartYear }))}
            className={`text-left transition-opacity hover:opacity-80 active:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 ${className}`}
        >
            {children}
        </button>
    );
};

export default PlayerButton;
