import type { MatchEvent } from '../types';
import { getEventVisualType } from '../utils/eventVisualType';

interface IconProps {
  className?: string;
}

const GoalBallIcon = ({ className = 'w-4 h-4' }: IconProps) => (
    <svg viewBox="0 0 24 24" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="#eab308" strokeWidth="1.6" />
        <path d="M12 8l2.8 2-1.1 3.1h-3.4L9.2 10 12 8Z" stroke="#eab308" strokeWidth="1.3" fill="#eab308" fillOpacity="0.14" />
        <path d="M12 8V6.2M9.2 10 7.4 9.1M14.8 10 16.6 9.1M10.3 13.1 8.9 14.9M13.7 13.1 15.1 14.9" stroke="#eab308" strokeWidth="1.2" />
    </svg>
);

/** Assists: a football boot with studs, drawn like the goal ball beside it. */
export const AssistBootIcon = ({ className = 'w-4 h-4' }: IconProps) => (
    <svg viewBox="0 0 24 24" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3.6 5.2c.3 2.4-.5 5-.9 7.6v3h17.4c1.5 0 1.9-1.2 1.3-2.3-1-1.8-3.7-2-5.8-3.1-2.3-1.2-3.6-3-4.6-5.2-2 1.5-5 1.5-7.4 0Z" stroke="#eab308" strokeWidth="1.6" fill="#eab308" fillOpacity="0.14" />
        <path d="m12.6 8.2-1.9 1.4M14.9 10.1l-1.5 1.8" stroke="#eab308" strokeWidth="1.3" />
        <path d="M5 16.6v2.6M9 16.6v2.6M15 16.6v2.6M19 16.6v2.6" stroke="#eab308" strokeWidth="2" />
    </svg>
);

interface MatchEventIconProps {
  event: Partial<MatchEvent>;
  className?: string;
}

const MatchEventIcon = ({ event, className = 'w-4 h-4' }: MatchEventIconProps) => {
    const eventType = getEventVisualType(event);

    if (eventType === 'goal') {
        return <GoalBallIcon className={className} />;
    }

    if (eventType === 'substitution') {
        return (
            <svg viewBox="0 0 16 16" className={className} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 13V3m0 0L2.5 5.5M5 3l2.5 2.5" stroke="#34d399" strokeWidth="1.6" />
                <path d="M11 3v10m0 0 2.5-2.5M11 13l-2.5-2.5" stroke="#fb7185" strokeWidth="1.6" />
            </svg>
        );
    }

    if (eventType === 'yellow-card') {
        return (
            <svg viewBox="0 0 12 16" className={className} aria-hidden="true">
                <rect x="1" y="1" width="10" height="14" rx="1.5" fill="#eab308" />
            </svg>
        );
    }

    if (eventType === 'red-card') {
        return (
            <svg viewBox="0 0 12 16" className={className} aria-hidden="true">
                <rect x="1" y="1" width="10" height="14" rx="1.5" fill="#ef4444" />
            </svg>
        );
    }

    return null;
};

export default MatchEventIcon;
