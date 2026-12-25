const RESULTS = {
    win: { label: 'önde', color: 'text-emerald-400' },
    loss: { label: 'geride', color: 'text-rose-400' },
    draw: { label: 'berabere', color: 'text-slate-300' },
};

/** The running score beside a team in a table, own goals first and coloured by how that team is doing. */
const LiveScore = ({ score }: { score?: string }) => {
    if (!score) return null;
    const [own, other] = score.split('-').map(Number);
    const { label, color } = RESULTS[own > other ? 'win' : own < other ? 'loss' : 'draw'];
    return (
        <span className={`shrink-0 text-[11px] font-normal tabular-nums ${color}`}>
            <span className="sr-only">canlı, {label} </span>
            {score}
        </span>
    );
};

export default LiveScore;
