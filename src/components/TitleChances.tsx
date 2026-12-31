import { useEffect, useState } from 'react';
import { fetchLeagueFixtures } from '../services/api';
import type { LeagueMatch, StandingsRow } from '../types';
import { calculateTitleChances, calculateTitleHistory, formatChance, type ChancePair, type TitleChances as Chances } from '../utils/titleChances';
import { ChanceHeadline, ChanceSection, ChancesFailed, ChancesLoading, EnoughPoints, NextMatchTable, Places } from './ChanceParts';

const W = 350;
const H = 142;
const LEFT = 32;
// Today's number stands here, where no line can cross it.
const RIGHT = 46;
const TOP = 24;
const BOTTOM = 24;

// Opening the tab again does not count everything again.
const finished = new WeakMap<LeagueMatch[], { chances: Chances; history: number[] }>();

const HistoryChart = ({ history }: { history: number[] }) => {
    const last = history.length - 1;
    const best = history.indexOf(Math.max(...history));
    const step = history[best] > 0.5 ? 0.5 : history[best] > 0.2 ? 0.2 : 0.1;
    const top = Math.min(1, Math.max(1, Math.ceil(history[best] / step - 1e-9)) * step);
    const x = (index: number) => LEFT + index / last * (W - LEFT - RIGHT);
    const y = (chance: number) => H - BOTTOM - chance / top * (H - TOP - BOTTOM);
    const ticks = last > 6 ? [0, Math.round(last / 2), last] : [0, last];
    return (
        <svg
            viewBox={`0 0 ${W} ${H}`}
            className="mt-3 w-full"
            role="img"
            aria-label={`En yüksek ${formatChance(history[best])}, ${best + 1}. maçtan sonra. Bugün ${formatChance(history[last])}.`}
        >
            {Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step).map((chance) => (
                <g key={chance}>
                    <line x1={LEFT} x2={W - RIGHT} y1={y(chance)} y2={y(chance)} stroke="var(--app-border)" />
                    <text x={0} y={y(chance) + 4} fontSize="0.6875rem" fill="var(--app-muted)">%{Math.round(chance * 100)}</text>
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
                <text x={x(best)} y={y(history[best]) - 10} textAnchor={best === 0 ? 'start' : 'middle'} fontSize="0.75rem" fontWeight="700" fill="var(--app-text)">{formatChance(history[best])}</text>
            )}
            <text x={x(last) + 9} y={y(history[last]) + 4} fontSize="0.75rem" fontWeight="700" fill="var(--app-text)">{formatChance(history[last])}</text>
            {ticks.map((index) => (
                <text key={index} x={x(index)} y={H - 6} textAnchor={index === last ? 'end' : index === 0 ? 'start' : 'middle'} fontSize="0.6875rem" fill="var(--app-muted)">{index + 1}. maç</text>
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

    if (failed) return <ChancesFailed />;
    if (!chances) return <ChancesLoading />;

    const { next } = chances;
    const toRow = (pair: ChancePair) => [pair.title, pair.topFour];
    return (
        <div className="px-4 pb-6 pt-5">
            <ChanceHeadline items={[['Şampiyonluk ihtimali', chances.now.title], ['İlk 4 ihtimali', chances.now.topFour]]} />
            {next && (
                <NextMatchTable
                    match={next.match}
                    isHome={next.isHome}
                    columns={['Şampiyonluk', 'İlk 4']}
                    results={[toRow(next.win), toRow(next.draw), toRow(next.loss)]}
                />
            )}
            {chances.ownRemaining > 0 && chances.enough.length > 1 && (
                <EnoughPoints
                    title="Şampiyonluk kaç puana gelir?"
                    points={chances.points}
                    ownRemaining={chances.ownRemaining}
                    totals={chances.enough.map(({ points, title }, index) => ({ points, chance: title, isTop: index === chances.enough.length - 1 }))}
                />
            )}
            <Places places={chances.places} />
            {history.length > 1 && (
                <ChanceSection title="Şampiyonluk şansı, hafta hafta"><HistoryChart history={history} /></ChanceSection>
            )}
            <p className="mt-5 text-xs leading-5 text-slate-400">
                Kalan {chances.remaining} maç binlerce kez oynatılıp sayılıyor. Hesap, takımların bu sezon ve geçen sezon attığı ve yediği gollere bakar.
            </p>
        </div>
    );
};

export default TitleChances;
