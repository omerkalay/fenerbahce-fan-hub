/** Round arrow beside a substitution: up for the player coming on, down for the one going off. */
export default function SubArrow({ direction, className = 'h-4 w-4' }: { direction: 'in' | 'out'; className?: string }) {
    const comingOn = direction === 'in';
    return (
        <svg viewBox="0 0 16 16" className={`shrink-0 ${className}`} fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="8" fill={comingOn ? '#10b981' : '#f43f5e'} />
            <path
                d={comingOn ? 'M8 11.8V4.6M4.9 7.6 8 4.4l3.1 3.2' : 'M8 4.2v7.2M4.9 8.4 8 11.6l3.1-3.2'}
                stroke="#fff"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}
