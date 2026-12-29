import { ChevronDown } from 'lucide-react';
import type { ShowMore } from '../hooks/useShowMore';

/** The "Daha Fazla" line under a shortened list. */
const ShowMoreButton = ({ expanded, onToggle, className = 'w-full justify-center border-t border-white/5' }: ShowMore & { className?: string }) => (
    <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className={`flex min-h-11 items-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-slate-300 ${className}`}
    >
        <span>{expanded ? 'Daha Az' : 'Daha Fazla'}</span>
        <ChevronDown size={14} className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
    </button>
);

export default ShowMoreButton;
