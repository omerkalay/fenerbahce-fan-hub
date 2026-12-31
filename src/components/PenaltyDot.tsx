/** A penalty: full for a goal, hollow for a miss, yellow for ours. */
const PenaltyDot = ({ scored, own = false }: { scored: boolean; own?: boolean }) => {
    const tone = scored
        ? own ? 'bg-yellow-400' : 'bg-slate-300'
        : own ? 'border-2 border-yellow-400/70' : 'border-2 border-slate-500';
    return <span className={`h-3 w-3 shrink-0 rounded-full ${tone}`} aria-hidden="true" />;
};

export default PenaltyDot;
