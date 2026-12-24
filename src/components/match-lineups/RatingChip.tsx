import { formatRating, ratingTone } from '../../utils/lineupContributions';

/** SofaScore rating; renders nothing for players without one. */
export default function RatingChip({ rating, className = '' }: { rating?: number; className?: string }) {
    const label = formatRating(rating);
    if (!label) return null;
    return (
        <span className={`shrink-0 rounded-md text-center font-black tabular-nums ${ratingTone(rating!)} ${className}`} aria-label={`Puan ${label}`}>
            {label}
        </span>
    );
}
