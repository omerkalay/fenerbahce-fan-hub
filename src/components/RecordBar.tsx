import type { MatchRecord } from '../types';

/** Wins, draws and losses as one line, each as long as its share. */
const RecordBar = ({ won, drawn, lost }: MatchRecord) => (
    <span className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {won > 0 && <span className="bg-emerald-400" style={{ flexGrow: won }} />}
        {drawn > 0 && <span className="bg-slate-400" style={{ flexGrow: drawn }} />}
        {lost > 0 && <span className="bg-rose-400" style={{ flexGrow: lost }} />}
    </span>
);

export default RecordBar;
