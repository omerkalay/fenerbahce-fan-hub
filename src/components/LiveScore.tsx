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
        <span className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-normal tabular-nums ${color}`}>
            {/* Keeps a grey, level score readable as one that is still on. */}
            <span className="h-1 w-1 rounded-full bg-current max-[359px]:hidden motion-safe:animate-live-dot" aria-hidden="true" />
            <span className="sr-only">canlı, {label} </span>
            {score}
        </span>
    );
};

export default LiveScore;
