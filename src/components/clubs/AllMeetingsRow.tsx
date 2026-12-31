import { ChevronRight } from 'lucide-react';
import { useClubCards } from '../../contexts/clubCardsContextDef';
import { useOpponents } from '../../hooks/useOpponents';
import { countMatches, totalRecord } from '../../utils/opponentRecords';

/** Leads from a club's page to every match we played against it; empty for a club we have not met. */
const AllMeetingsRow = ({ teamId }: { teamId?: string | null }) => {
    const openCard = useClubCards();
    const opponent = useOpponents().find(({ id }) => id === teamId);
    if (!openCard || !opponent) return null;

    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => openCard({ kind: 'meetings', opponent })}
            className="mt-2 flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-semibold text-[var(--app-text)]"
        >
            Fenerbahçe ile bütün maçları
            <span className="flex shrink-0 items-center gap-2 text-xs font-normal text-[var(--app-muted)]">
                {countMatches(totalRecord(opponent))} maç
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
        </button>
    );
};

export default AllMeetingsRow;
