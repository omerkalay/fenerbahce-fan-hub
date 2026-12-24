import type { MatchReactionRow as Row } from '../utils/matchReactions';

const MatchReactionRow = ({ row }: { row: Row }) => (
    <li className="flex gap-3 px-4 py-2">
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-bold text-slate-200">
            {row.name.charAt(0)}
        </span>
        <div className="min-w-0 flex-1">
            <p className="flex gap-1.5 text-[13px] leading-4 text-slate-400">
                <span className="truncate font-semibold text-slate-200">{row.name}</span>
                {row.minute && <span className="shrink-0 tabular-nums">· {row.minute}</span>}
            </p>
            <p className={row.isEmoji ? 'text-xl leading-7' : 'text-[15px] leading-6 text-white'}>{row.text}</p>
        </div>
    </li>
);

export default MatchReactionRow;
