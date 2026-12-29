import type { ReactNode } from 'react';
import { useClubCards } from '../../contexts/clubCardsContextDef';

interface TeamButtonProps {
    /** ESPN id. Without it, and without a match, the content stays plain. */
    teamId?: string | number | null;
    /** Our match the club was tapped in; tells the season to look for our meetings. */
    matchDate?: number;
    /** Our match against this club, for data without ESPN ids. */
    opponent?: { matchDate: number; name: string };
    className?: string;
    children: ReactNode;
}

/** Wraps a club's crest, name or row so that tapping it opens the club's card. */
const TeamButton = ({ teamId, matchDate, opponent, className = '', children }: TeamButtonProps) => {
    const openCard = useClubCards();
    if (!openCard || (!teamId && !opponent)) return <span className={className}>{children}</span>;

    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
                if (teamId) openCard({ kind: 'team', teamId: String(teamId), matchDate });
                else if (opponent) openCard({ kind: 'opponent', ...opponent });
            }}
            className={`transition-opacity hover:opacity-80 active:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 ${className}`}
        >
            {children}
        </button>
    );
};

export default TeamButton;
