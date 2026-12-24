import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import BottomSheet from './BottomSheet';
import type { SeasonOption } from '../utils/seasons';

interface SeasonSelectorProps {
    value: number;
    options: SeasonOption[];
    onChange: (seasonStartYear: number) => void;
    className?: string;
}

/** The season as plain text; the choices open from the bottom of the screen. */
const SeasonSelector: React.FC<SeasonSelectorProps> = ({ value, options, onChange, className = '' }) => {
    const [open, setOpen] = useState(false);
    const label = options.find((option) => option.startYear === value)?.label ?? String(value);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label={`Sezon seç: ${label}`}
                className={`season-selector inline-flex h-10 items-center gap-1 text-[15px] font-semibold text-slate-200 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 ${className}`}
            >
                {label}
                <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
            </button>
            {open && (
                <BottomSheet title="Sezon" onClose={() => setOpen(false)}>
                    {options.map((option) => {
                        const selected = option.startYear === value;
                        return (
                            <button
                                key={option.startYear}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => {
                                    if (!selected) onChange(option.startYear);
                                    setOpen(false);
                                }}
                                className={`flex h-14 w-full items-center gap-2 px-5 text-left text-base transition-colors hover:bg-[var(--app-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-yellow-400 ${selected ? 'font-bold text-[var(--app-text)]' : 'font-medium text-[var(--app-text-soft)]'}`}
                            >
                                {option.label}
                                {option.badge && <span className="text-[13px] font-medium text-[var(--app-muted)]">{option.badge}</span>}
                                {selected && <Check className="ml-auto h-5 w-5 text-[var(--app-accent)]" aria-hidden="true" />}
                            </button>
                        );
                    })}
                </BottomSheet>
            )}
        </>
    );
};

export default SeasonSelector;
