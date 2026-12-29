import { CUP_NIGHT_LINES as LINES } from '../theme/cupNightLines';

/**
 * Europa League and Conference League night backdrop: arcs of thin lines around
 * two corners. The colours come from the match skin in index.css, so both cups
 * share one drawing.
 */

const GLOWING = LINES.filter(({ coloured }) => coloured);

const Arcs = ({ className, id }: { className: string; id: string }) => (
    <svg className={`cup-night-arcs ${className}`} viewBox="0 0 700 700" focusable="false">
        <defs>
            <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="var(--cup-line)" stopOpacity="0" />
                <stop offset="0.35" stopColor="var(--cup-line)" />
                <stop offset="0.6" stopColor="var(--cup-line-soft)" />
                <stop offset="1" stopColor="var(--cup-line)" stopOpacity="0" />
            </linearGradient>
            <filter id={`${id}-glow`} x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="7" />
            </filter>
        </defs>
        <g fill="none" stroke={`url(#${id})`} strokeWidth="6" opacity="0.5" filter={`url(#${id}-glow)`}>
            {GLOWING.map(({ radius }) => <circle key={radius} cx="700" cy="0" r={radius} />)}
        </g>
        <g fill="none">
            {LINES.map(({ radius, coloured, tone }) => (
                <circle
                    key={radius}
                    cx="700"
                    cy="0"
                    r={radius}
                    stroke={coloured ? `url(#${id})` : 'var(--cup-line-soft)'}
                    strokeWidth={coloured ? 1.8 : 1}
                    opacity={coloured ? 1 : tone}
                />
            ))}
        </g>
    </svg>
);

const CupNightBackdrop = () => (
    <div className="cup-night-backdrop" aria-hidden="true">
        <Arcs className="cup-night-arcs--top" id="cup-arcs-top" />
        <Arcs className="cup-night-arcs--bottom" id="cup-arcs-bottom" />
    </div>
);

export default CupNightBackdrop;
