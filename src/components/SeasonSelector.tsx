import PillSelect from './PillSelect';
import type { SeasonOption } from '../utils/seasons';

interface SeasonSelectorProps {
    value: number;
    options: SeasonOption[];
    onChange: (seasonStartYear: number) => void;
    className?: string;
}

const SeasonSelector: React.FC<SeasonSelectorProps> = ({ value, options, onChange, className }) => (
    <PillSelect label="Sezon seç" value={value} onChange={(next) => onChange(Number(next))} className={`w-28 ${className ?? ''}`}>
        {options.map((option) => (
            <option key={option.startYear} value={option.startYear} className="bg-[#040919] text-white">{option.label}</option>
        ))}
    </PillSelect>
);

export default SeasonSelector;
