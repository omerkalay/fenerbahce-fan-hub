import { describeClock } from '../utils/kickoffClock';

/** Names the place whose time a list is in, for devices abroad. */
const ClockNote = ({ className = '' }: { className?: string }) => {
    const place = describeClock();
    return place && <span className={`shrink-0 text-xs font-normal text-[var(--app-muted)] ${className}`}>{place}</span>;
};

export default ClockNote;
