import { Check } from 'lucide-react';

interface PollOptionProps {
  label: string;
  percentage: number;
  onClick: () => void;
  disabled: boolean;
  /** Shows percentages instead of the empty circle. Follows `disabled` when left out. */
  showResult?: boolean;
  isWinner: boolean;
  isUserChoice: boolean;
}

const PollOption = ({ label, percentage, onClick, disabled, showResult = disabled, isWinner, isUserChoice }: PollOptionProps) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`block w-full border-b border-white/5 py-2 text-left transition-colors last-of-type:border-0 ${disabled ? 'cursor-default' : 'cursor-pointer hover:bg-white/5 active:bg-white/5'}`}
    >
      <span className="flex min-h-9 items-center justify-between gap-3">
        <span className={`flex min-w-0 items-center gap-2 text-[15px] text-white ${isUserChoice ? 'font-bold' : 'font-medium'}`}>
          <span className="min-w-0 break-words">{label}</span>
          {isUserChoice && <Check className="h-4 w-4 shrink-0" aria-label="Senin oyun" />}
        </span>
        {showResult ? (
          <span className="shrink-0 text-sm font-bold tabular-nums text-white">%{percentage}</span>
        ) : (
          <span className="h-5 w-5 shrink-0 rounded-full border-2 border-white/25" aria-hidden="true" />
        )}
      </span>
      {showResult && (
        <span className="mb-1.5 block h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <span
            className={`block h-full rounded-full transition-all duration-1000 ease-out ${isWinner ? 'bg-yellow-400' : 'bg-slate-500'}`}
            style={{ width: `${percentage}%` }}
          />
        </span>
      )}
    </button>
  );
};

export default PollOption;
