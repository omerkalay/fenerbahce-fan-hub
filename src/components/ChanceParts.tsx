import type { ReactNode } from 'react';
import type { LeagueMatch } from '../types';
import { formatChance } from '../utils/titleChances';

const SHOWN_PLACES = 8;

const dayFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' });

export const ChanceSection = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
    <section className="mt-5 border-t border-white/10 pt-5" aria-label={title}>
        <h4 className="text-base font-bold text-white">{title}</h4>
        {note && <p className="mt-0.5 text-xs text-slate-400">{note}</p>}
        {children}
    </section>
);

/** Two big numbers side by side. */
export const ChanceHeadline = ({ items }: { items: Array<[label: string, chance: number]> }) => (
    <dl className="grid grid-cols-2 gap-4">
        {items.map(([label, chance]) => (
            <div key={label} className="flex flex-col-reverse gap-1">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="text-4xl font-bold tabular-nums text-white">{formatChance(chance)}</dd>
            </div>
        ))}
    </dl>
);

interface NextMatchTableProps {
    match: LeagueMatch;
    isHome: boolean;
    opponent?: string;
    columns: [string, string];
    /** Won, drawn and lost, each with one chance per column. */
    results: [number[], number[], number[]];
}

export const NextMatchTable = ({ match, isHome, opponent, columns, results }: NextMatchTableProps) => {
    const day = dayFormat.format(new Date(match.date));
    const note = [opponent, match.timeValid ? day : `${day} haftası`, isHome ? 'iç saha' : 'deplasman'].filter(Boolean).join(', ');
    return (
        <ChanceSection title="Sıradaki maç ne değiştirir?" note={note}>
            <table className="mt-1 w-full text-sm tabular-nums">
                <thead>
                    <tr className="text-right text-xs text-slate-400">
                        <th><span className="sr-only">Sonuç</span></th>
                        <th className="w-24 pb-1.5 font-normal">{columns[0]}</th>
                        <th className="w-16 pb-1.5 font-normal">{columns[1]}</th>
                    </tr>
                </thead>
                <tbody>
                    {['Kazanırsak', 'Berabere kalırsak', 'Kaybedersek'].map((label, index) => (
                        <tr key={label} className="border-t border-white/5 text-right font-bold text-white">
                            <th scope="row" className="py-2.5 text-left font-normal text-slate-300">{label}</th>
                            {results[index].map((chance, column) => <td key={columns[column]}>{formatChance(chance)}</td>)}
                        </tr>
                    ))}
                </tbody>
            </table>
        </ChanceSection>
    );
};

/** How likely each final points total is to be enough. */
export const EnoughPoints = ({ title, points, ownRemaining, totals }: {
    title: string;
    points: number;
    ownRemaining: number;
    totals: Array<{ points: number; chance: number; isTop: boolean }>;
}) => (
    <ChanceSection title={title} note={`Şu an ${points} puandayız, ${ownRemaining} maç kaldı`}>
        <ul className="mt-3 space-y-2">
            {totals.map(({ points: total, chance, isTop }) => (
                <li key={total} className={`grid grid-cols-[3.5rem_1fr_2.75rem] items-center gap-2 text-sm tabular-nums ${isTop ? 'font-bold text-yellow-400' : 'text-slate-300'}`}>
                    <span>{total} puan</span>
                    <span aria-hidden="true" className={`block h-1.5 rounded-full ${isTop ? 'bg-yellow-400' : 'bg-slate-500'}`} style={{ width: `${chance * 100}%` }} />
                    <span className="text-right">{formatChance(chance)}</span>
                </li>
            ))}
        </ul>
    </ChanceSection>
);

export const Places = ({ places }: { places: number[] }) => {
    const highest = Math.max(...places);
    const likeliest = places.indexOf(highest);
    const first = Math.max(0, Math.min(likeliest - SHOWN_PLACES / 2, places.length - SHOWN_PLACES));
    return (
        <ChanceSection title="Kaçıncı bitiririz?">
            <ul className="mt-3 space-y-2">
                {places.slice(first, first + SHOWN_PLACES).map((share, offset) => {
                    const place = first + offset;
                    const top = place === likeliest;
                    return (
                        <li key={place} className={`grid grid-cols-[3.5rem_1fr_2.75rem] items-center gap-2 text-sm tabular-nums ${top ? 'font-bold text-yellow-400' : 'text-slate-300'}`}>
                            <span>{place + 1}. sıra</span>
                            <span aria-hidden="true" className={`block h-1.5 rounded-full ${top ? 'bg-yellow-400' : 'bg-slate-500'}`} style={{ width: `${share / highest * 100}%` }} />
                            <span className="text-right">{formatChance(share)}</span>
                        </li>
                    );
                })}
            </ul>
        </ChanceSection>
    );
};

export const ChancesLoading = () => (
    <div className="flex h-64 flex-col items-center justify-center gap-4 text-sm text-slate-400" role="status">
        <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-yellow-400" />
        Kalan maçlar oynatılıyor
    </div>
);

export const ChancesFailed = () => (
    <p className="px-5 py-12 text-center text-sm text-slate-400">Şansımız şu anda hesaplanamadı. Biraz sonra tekrar deneyebilirsin.</p>
);
