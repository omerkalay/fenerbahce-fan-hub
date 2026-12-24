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
      className={`relative w-full min-h-12 rounded-xl overflow-hidden transition-all duration-300 group ${disabled ? 'cursor-default' : 'hover:scale-[1.02] active:scale-[0.98] cursor-pointer'}`}
    >
      <div className="absolute inset-0 bg-white/5" />
      <div
        className={`absolute inset-y-0 left-0 transition-all duration-1000 ease-out ${isUserChoice ? 'bg-green-500/30' : isWinner ? 'bg-yellow-400/20' : 'bg-blue-600/30'}`}
        style={{ width: `${percentage}%` }}
      />

      <div className="relative flex min-h-12 items-center justify-between gap-3 px-4 py-2">
        <span className={`min-w-0 break-words text-left font-medium transition-colors ${isUserChoice ? 'text-green-400' : isWinner ? 'text-yellow-400' : 'text-white'}`}>
          {label} {isUserChoice && '✓'}
        </span>

        <div className="flex shrink-0 items-center gap-2">
          {showResult ? (
            <span className="text-sm font-bold text-white/90">{percentage}%</span>
          ) : (
            <div className="w-4 h-4 rounded-full border-2 border-white/20 group-hover:border-yellow-400 transition-colors" />
          )}
        </div>
      </div>
    </button>
  );
};

export default PollOption;
