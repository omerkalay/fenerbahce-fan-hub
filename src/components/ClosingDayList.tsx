import type { ClosingDay, ClosingDays } from '../utils/transferWindows';

const ClosingDayRow = ({ row, isOwn = false }: { row: ClosingDay; isOwn?: boolean }) => {
    const color = isOwn ? 'text-yellow-400' : 'text-[var(--app-text)]';
    return (
        <li className={`flex items-center gap-3 border-b border-white/5 py-2.5 last:border-0 ${row.isClosed ? 'opacity-50' : ''}`}>
            <img
                src={row.flagUrl}
                alt=""
                className="h-7 w-7 shrink-0 object-contain"
                onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
            />
            <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-semibold ${color}`}>{row.name}</span>
                <span className="block truncate text-xs text-[var(--app-muted)]">{row.note}</span>
            </span>
            <span className={`shrink-0 text-sm font-semibold tabular-nums ${color}`}>{row.day}</span>
        </li>
    );
};

/** The last day of the transfer window in Türkiye and in the leagues our players come from and go to. */
const ClosingDayList = ({ days }: { days: ClosingDays }) => (
    <>
        <ul><ClosingDayRow row={days.turkey} isOwn /></ul>
        {days.groups.map(({ title, rows }) => (
            <section key={title} className="pt-3">
                <h3 className="text-xs text-[var(--app-muted)]">{title}</h3>
                <ul>{rows.map((row) => <ClosingDayRow key={row.code} row={row} />)}</ul>
            </section>
        ))}
    </>
);

export default ClosingDayList;
