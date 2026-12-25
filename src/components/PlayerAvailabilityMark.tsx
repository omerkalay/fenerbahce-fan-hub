import { Plus } from 'lucide-react';
import type { UnavailableStatus } from '../utils/playerAvailability';

const LABELS: Record<UnavailableStatus, { text: string; className: string }> = {
    injured: { text: 'Sakat', className: 'text-red-300' },
    suspended: { text: 'Cezalı', className: 'text-yellow-300' },
    doubtful: { text: 'Belirsiz', className: 'text-orange-300' }
};

/** The bare sign: medical cross, booking card or question mark. */
export const PlayerAvailabilitySign = ({ status }: { status: UnavailableStatus }) => (
    <>
        {status === 'injured' && <Plus aria-hidden="true" className="h-3.5 w-3.5 text-red-400" strokeWidth={4} />}
        {status === 'suspended' && <span aria-hidden="true" className="h-2.5 w-[7px] rotate-6 rounded-[1.5px] bg-yellow-400" />}
        {status === 'doubtful' && <span aria-hidden="true" className="text-[11px] font-black leading-none text-orange-300">?</span>}
    </>
);

/** Small icon on a player photo's corner. */
export const PlayerAvailabilityIcon = ({ status, className = '' }: { status: UnavailableStatus; className?: string }) => (
    <span
        role="img"
        aria-label={LABELS[status].text}
        className={`pointer-events-none absolute z-20 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-white/15 bg-slate-950 ${className}`}
    >
        <PlayerAvailabilitySign status={status} />
    </span>
);

/** Takes the place of the position label under an unavailable player's name. */
export const PlayerAvailabilityLabel = ({ status }: { status: UnavailableStatus }) => (
    <span aria-hidden="true" className={`pointer-events-none font-semibold ${LABELS[status].className}`}>
        {LABELS[status].text}
    </span>
);
