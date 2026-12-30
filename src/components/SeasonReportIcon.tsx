/** A small school report card, or the year itself, for the round button and the report's own header. */
const SeasonReportIcon = ({ year, className = '' }: { year?: number; className?: string }) => (year ? (
    <svg viewBox="0 0 56 56" className={`block rounded-full bg-[#14204a] ${className}`} aria-hidden="true">
        <text x="28" y="34" textAnchor="middle" fontSize="17" fontWeight="800" fill="#fff">{year}</text>
    </svg>
) : (
    <svg viewBox="0 0 56 56" className={`block rounded-full bg-[#14204a] ${className}`} aria-hidden="true">
        <g transform="rotate(-7 28 28)" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <rect x="15" y="9" width="27" height="37" rx="2.5" fill="#fbfaf5" />
            <path d="M15 17v-5.5A2.5 2.5 0 0 1 17.5 9h22a2.5 2.5 0 0 1 2.5 2.5V17z" fill="#1d3a8a" />
            <path d="M20 13h17" stroke="#fff" strokeWidth="2" />
            <path d="M19 23h11M19 29h11M19 35h11" stroke="#94a3b8" strokeWidth="2" />
            <path d="M34 23h4M34 29h4M34 35h4" stroke="#1d3a8a" strokeWidth="2.6" />
            <path d="M25 41l2.5 2.3 5-5" stroke="#dc2626" strokeWidth="2.2" />
        </g>
    </svg>
));

export default SeasonReportIcon;
