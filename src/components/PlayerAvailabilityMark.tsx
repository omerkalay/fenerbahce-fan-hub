import { Ban, Plus } from 'lucide-react';
import { getBanCard, type UnavailableEntry, type UnavailableStatus } from '../utils/playerAvailability';

type MarkedEntry = Pick<UnavailableEntry, 'status' | 'detail'>;

const LABELS: Record<UnavailableStatus, string> = {
    injured: 'Sakat',
    suspended: 'Cezalı',
    doubtful: 'Belirsiz'
};

const BAN_TEXT = { red: 'text-red-300', yellow: 'text-yellow-300' };
const BAN_CARD = { red: 'bg-red-500', yellow: 'bg-yellow-400' };

const labelColor = ({ status, detail }: MarkedEntry) => {
    if (status === 'injured') return 'text-red-300';
    if (status === 'doubtful') return 'text-orange-300';
    const card = getBanCard(detail);
    return card ? BAN_TEXT[card] : 'text-slate-300';
};

/** The bare sign: medical cross, question mark, or for a ban the card it came from. */
export const PlayerAvailabilitySign = ({ entry }: { entry: MarkedEntry }) => {
    if (entry.status === 'injured') return <Plus aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-red-400" strokeWidth={4} />;
    if (entry.status === 'doubtful') return <span aria-hidden="true" className="shrink-0 text-[0.6875rem] font-black leading-none text-orange-300">?</span>;
    const card = getBanCard(entry.detail);
    return card
        ? <span aria-hidden="true" data-ban-card={card} className={`h-2.5 w-[7px] shrink-0 rotate-6 rounded-[1.5px] ${BAN_CARD[card]}`} />
        : <Ban aria-hidden="true" className="h-3 w-3 shrink-0 text-slate-300" strokeWidth={3} />;
};

/** Small icon on a player photo's corner. */
export const PlayerAvailabilityIcon = ({ entry, className = '' }: { entry: MarkedEntry; className?: string }) => (
    <span
        role="img"
        aria-label={LABELS[entry.status]}
        className={`pointer-events-none absolute z-20 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-white/15 bg-slate-950 ${className}`}
    >
        <PlayerAvailabilitySign entry={entry} />
    </span>
);

/** Takes the place of the position label under an unavailable player's name. */
export const PlayerAvailabilityLabel = ({ entry }: { entry: MarkedEntry }) => (
    <span aria-hidden="true" className={`pointer-events-none font-semibold ${labelColor(entry)}`}>
        {LABELS[entry.status]}
    </span>
);
