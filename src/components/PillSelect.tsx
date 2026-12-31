import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface PillSelectProps {
    label: string;
    value: string | number;
    onChange: (value: string) => void;
    children: ReactNode;
    className?: string;
}

/** A small picker whose list opens in place, drawn by the phone itself. */
const PillSelect = ({ label, value, onChange, children, className = '' }: PillSelectProps) => (
    <div className={`relative ${className}`}>
        <select
            aria-label={label}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-10 w-full appearance-none rounded-full bg-white/10 pl-4 pr-9 text-sm large:pl-3.5 large:pr-8 font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-yellow-400"
        >
            {children}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-3 h-4 w-4 large:right-2.5 text-slate-400" />
    </div>
);

export default PillSelect;
