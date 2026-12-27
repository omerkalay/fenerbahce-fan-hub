import { describeClock, isTurkeyClock } from '../utils/kickoffClock';

/** "TSİ" right after a kickoff. Abroad it stays out and the list's ClockNote names the place. */
export const ClockTag = () => (
    isTurkeyClock() ? <span className="ml-1 text-[11px] font-normal text-[var(--app-muted)]">TSİ</span> : null
);

/** Names the place whose time a list is in, for devices abroad. */
export const ClockNote = ({ className = '' }: { className?: string }) => (
    isTurkeyClock() ? null : <span className={`shrink-0 text-xs font-normal text-[var(--app-muted)] ${className}`}>{describeClock()}</span>
);
