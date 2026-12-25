import { useEffect, useState, type ReactNode } from 'react';
import { fetchLeagueFixtures } from '../services/api';
import type { LeagueMatch, StandingsRow } from '../types';
import { calculateTitleChances, calculateTitleHistory, formatChance, type NextMatchChances, type TitleChances as Chances } from '../utils/titleChances';

const SHOWN_PLACES = 8;
const W = 350;
const H = 132;
const LEFT = 32;
const RIGHT = 10;
const TOP = 14;
const BOTTOM = 24;

const dayFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' });

// Opening the tab again does not count everything again.
const finished = new WeakMap<LeagueMatch[], { chances: Chances; history: number[] }>();

const Section = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
    <section className="mt-5 border-t border-white/10 pt-5" aria-label={title}>
        <h4 className="text-sm font-bold text-white">{title}</h4>
        {note && <p className="mt-0.5 text-xs text-slate-400">{note}</p>}
        {children}
    </section>
);

const NextMatch = ({ next }: { next: NextMatchChances }) => {
    const day = dayFormat.format(new Date(next.match.date));
    return (
        <Section
            title="Sıradaki maç ne değiştirir?"
            note={`${next.match.timeValid ? day : `${day} haftası`}, ${next.isHome ? 'iç saha' : 'deplasman'}`}
        >
            <table className="mt-1 w-full text-sm tabular-nums">
                <thead>
                    <tr className="text-right text-xs text-slate-400">
                        <th><span className="sr-only">Sonuç</span></th>
                        <th className="w-24 pb-1.5 font-normal">Şampiyonluk</th>
                        <th className="w-16 pb-1.5 font-normal">İlk 4</th>
                    </tr>
                </thead>
                <tbody>
                    {([['Kazanırsak', next.win], ['Berabere kalırsak', next.draw], ['Kaybedersek', next.loss]] as const).map(([label, pair]) => (
                        <tr key={label} className="border-t border-white/5 text-right font-bold text-white">
                            <th scope="row" className="py-2.5 text-left font-normal text-slate-300">{label}</th>
                            <td>{formatChance(pair.title)}</td>
                            <td>{formatChance(pair.topFour)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </Section>
    );
};

const Places = ({ places }: { places: number[] }) => {
    const highest = Math.max(...places);
    const likeliest = places.indexOf(highest);
    const first = Math.max(0, Math.min(likeliest - SHOWN_PLACES / 2, places.length - SHOWN_PLACES));
    return (
        <Section title="Kaçıncı bitiririz?">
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
        </Section>
    );
};

const HistoryChart = ({ history }: { history: number[] }) => {
    const last = history.length - 1;
    const best = history.indexOf(Math.max(...history));
    const step = history[best] > 0.5 ? 0.5 : history[best] > 0.2 ? 0.2 : 0.1;
    const top = Math.min(1, Math.max(1, Math.ceil(history[best] / step - 1e-9)) * step);
    const x = (index: number) => LEFT + index / last * (W - LEFT - RIGHT);
    const y = (chance: number) => H - BOTTOM - chance / top * (H - TOP - BOTTOM);
    const ticks = last > 6 ? [0, Math.round(last / 2), last] : [0, last];
    const nearEnd = best > last * 0.75;
    return (
        <svg
            viewBox={`0 0 ${W} ${H}`}
            className="mt-3 w-full"
            role="img"
            aria-label={`En yüksek ${formatChance(history[best])}, ${best + 1}. maçtan sonra. Bugün ${formatChance(history[last])}.`}
        >
            {Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step).map((chance) => (
                <g key={chance}>
                    <line x1={LEFT} x2={W} y1={y(chance)} y2={y(chance)} stroke="var(--app-border)" />
                    <text x={0} y={y(chance) + 4} fontSize="11" fill="var(--app-muted)">%{Math.round(chance * 100)}</text>
                </g>
            ))}
            <polyline
                points={history.map((chance, index) => `${x(index).toFixed(1)},${y(chance).toFixed(1)}`).join(' ')}
                fill="none" stroke="#facc15" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
            />
            {[...new Set([best, last])].map((index) => (
                <circle key={index} cx={x(index)} cy={y(history[index])} r="4.5" fill="#facc15" stroke="var(--app-surface)" strokeWidth="2" />
            ))}
            {best < last && (
                <text x={x(best) + (nearEnd ? -9 : 9)} y={y(history[best]) + 4} textAnchor={nearEnd ? 'end' : 'start'} fontSize="12" fontWeight="700" fill="var(--app-text)">{formatChance(history[best])}</text>
            )}
            <text x={x(last)} y={y(history[last]) + (history[last] > top * 0.85 ? 18 : -10)} textAnchor="end" fontSize="12" fontWeight="700" fill="var(--app-text)">{formatChance(history[last])}</text>
            {ticks.map((index) => (
                <text key={index} x={x(index)} y={H - 6} textAnchor={index === last ? 'end' : index === 0 ? 'start' : 'middle'} fontSize="11" fill="var(--app-muted)">{index + 1}. maç</text>
            ))}
        </svg>
    );
};

/** Fenerbahçe's chances for the title and Europe, counted on the phone from real results. */
const TitleChances = ({ rows, matches, seasonStartYear }: { rows: StandingsRow[]; matches: LeagueMatch[]; seasonStartYear: number }) => {
    const [chances, setChances] = useState<Chances | null>(() => finished.get(matches)?.chances ?? null);
    const [history, setHistory] = useState<number[]>(() => finished.get(matches)?.history ?? []);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (finished.has(matches)) return;
        let cancelled = false;
        const count = async () => {
            const previous = await fetchLeagueFixtures(seasonStartYear - 1);
            const result = previous && await calculateTitleChances(rows, matches, previous, () => cancelled);
            if (cancelled) return;
            setChances(result);
            setFailed(!result);
            if (!previous || !result) return;
            // The chart takes longer, so it follows once the numbers are on the screen.
            const past = await calculateTitleHistory(rows, matches, previous, result.now.title, () => cancelled);
            if (cancelled || !past) return;
            finished.set(matches, { chances: result, history: past });
            setHistory(past);
        };
        void count();
        return () => { cancelled = true; };
    }, [rows, matches, seasonStartYear]);

    if (failed) return <p className="px-5 py-12 text-center text-sm text-slate-400">Şansımız şu anda hesaplanamadı. Biraz sonra tekrar deneyebilirsin.</p>;
    if (!chances) {
        return (
            <div className="flex h-64 flex-col items-center justify-center gap-4 text-sm text-slate-400" role="status">
                <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-yellow-400" />
                Kalan maçlar oynatılıyor
            </div>
        );
    }

    return (
        <div className="px-4 pb-6 pt-5">
            <dl className="grid grid-cols-2 gap-4">
                {[['Şampiyonluk', chances.now.title], ['İlk 4, Avrupa kupaları', chances.now.topFour]].map(([label, chance]) => (
                    <div key={label} className="flex flex-col-reverse gap-1">
                        <dt className="text-xs text-slate-400">{label}</dt>
                        <dd className="text-4xl font-bold tabular-nums text-white">{formatChance(Number(chance))}</dd>
                    </div>
                ))}
            </dl>
            {chances.next && <NextMatch next={chances.next} />}
            <Places places={chances.places} />
            {history.length > 1 && (
                <Section title="Şampiyonluk şansı, hafta hafta"><HistoryChart history={history} /></Section>
            )}
            <p className="mt-5 text-xs leading-5 text-slate-500">
                Kalan {chances.remaining} maç binlerce kez oynatılıp sayılıyor. Hesap, takımların bu sezon ve geçen sezon attığı ve yediği gollere bakar.
            </p>
        </div>
    );
};

export default TitleChances;
