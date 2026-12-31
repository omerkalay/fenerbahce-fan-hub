import { useState, type PointerEvent } from 'react';
import { useValueHistory } from '../../hooks/useValueHistory';
import { formatMarketValue, formatMonth, formatValueChange, type MonthlyValue } from '../../utils/marketValue';

const W = 350;
const H = 130;
const SIDE = 6;
const TOP = 22;
const BOTTOM = 38;
/** A smaller move than this share of the value stays a small move on the chart. */
const LEAST_SPAN = 0.25;

const changeTone = (change: number): string => {
    if (change === 0) return 'text-[var(--app-text-soft)]';
    return change > 0 ? 'text-emerald-400' : 'text-rose-400';
};

const ValueChart = ({ values, selected, onSelect }: { values: MonthlyValue[]; selected: number | null; onSelect: (index: number | null) => void }) => {
    const first = values[0].month;
    const last = values[values.length - 1].month;
    const amounts = values.map(({ value }) => value);
    const lowest = Math.min(...amounts);
    const highest = Math.max(...amounts);
    const span = Math.max(highest - lowest, highest * LEAST_SPAN);
    const base = (highest + lowest - span) / 2;

    const x = (month: number) => SIDE + ((month - first) / (last - first)) * (W - 2 * SIDE);
    const y = (value: number) => H - BOTTOM - ((value - base) / span) * (H - TOP - BOTTOM);
    const line = values.map(({ month, value }, index) => `${index ? 'L' : 'M'}${x(month).toFixed(1)} ${y(value).toFixed(1)}`).join('');
    const marked = values[selected ?? values.length - 1];

    const select = (event: PointerEvent<SVGSVGElement>) => {
        const { left, width } = event.currentTarget.getBoundingClientRect();
        const at = ((event.clientX - left) / width) * W;
        const distances = values.map(({ month }) => Math.abs(x(month) - at));
        onSelect(distances.indexOf(Math.min(...distances)));
    };
    const labels = highest === lowest ? [highest] : [highest, lowest];

    return (
        <svg
            viewBox={`0 0 ${W} ${H}`}
            className="mt-2 w-full touch-pan-y"
            role="img"
            aria-label={values.map(({ month, value }) => `${formatMonth(month)} ${formatMarketValue(value)}`).join(', ')}
            onPointerDown={select}
            onPointerMove={select}
            onPointerLeave={() => onSelect(null)}
            onPointerCancel={() => onSelect(null)}
        >
            {labels.map((value) => (
                <g key={value}>
                    <line x1={SIDE} x2={W - SIDE} y1={y(value)} y2={y(value)} stroke="var(--app-border)" />
                    <text x={SIDE} y={y(value) + (value === highest ? -7 : 15)} fontSize="0.75rem" fill="var(--app-muted)">{formatMarketValue(value)}</text>
                </g>
            ))}
            {selected !== null && <line x1={x(marked.month)} x2={x(marked.month)} y1={TOP} y2={H - BOTTOM} stroke="var(--app-muted)" strokeDasharray="2 3" />}
            <path d={line} fill="none" stroke="#facc15" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x(marked.month)} cy={y(marked.value)} r="5" fill="#facc15" stroke="var(--app-surface)" strokeWidth="2" />
            <text x={SIDE} y={H - 4} fontSize="0.75rem" fill="var(--app-muted)">{formatMonth(first, 'short')}</text>
            <text x={W - SIDE} y={H - 4} textAnchor="end" fontSize="0.75rem" fill="var(--app-muted)">{formatMonth(last, 'short')}</text>
        </svg>
    );
};

/** Today's value; from the second known month on also how it moved. */
const MarketValue = ({ playerId, value }: { playerId: string | number | null | undefined; value: number }) => {
    const values = useValueHistory(playerId);
    const [selected, setSelected] = useState<number | null>(null);
    const picked = selected === null ? null : values[selected];
    const change = values.length > 1 ? values[values.length - 1].value - values[0].value : 0;

    return (
        <section aria-label="Piyasa değeri" className="py-3 text-sm">
            <p className="flex items-center justify-between gap-4">
                <span className="text-[var(--app-text-soft)]">Piyasa değeri</span>
                <span className="shrink-0 font-bold tabular-nums text-[var(--app-text)]">{formatMarketValue(value)}</span>
            </p>
            {values.length > 1 && (
                <>
                    <p className="mt-1 flex items-center justify-between gap-4 text-xs text-[var(--app-muted)]">
                        <span>{picked ? formatMonth(picked.month) : `${formatMonth(values[0].month)} ayından beri`}</span>
                        <span className={`shrink-0 font-semibold tabular-nums ${picked ? 'text-[var(--app-text)]' : changeTone(change)}`}>
                            {picked ? formatMarketValue(picked.value) : formatValueChange(change)}
                        </span>
                    </p>
                    <ValueChart values={values} selected={picked ? selected : null} onSelect={setSelected} />
                </>
            )}
        </section>
    );
};

export default MarketValue;
