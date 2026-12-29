import { ChevronDown } from 'lucide-react';

/** The "Daha Fazla" line under a shortened list. */
const ShowMoreButton = ({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) => (
    <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-white/5 text-xs text-slate-400 transition-colors hover:text-slate-300"
    >
        <span>{expanded ? 'Daha Az' : 'Daha Fazla'}</span>
        <ChevronDown size={14} className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
    </button>
);

export default ShowMoreButton;
