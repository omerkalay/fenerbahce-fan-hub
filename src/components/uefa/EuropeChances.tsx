import { useEffect, useState } from 'react';
import { fetchLeagueFixtures } from '../../services/api';
import type { StandingsRow } from '../../types';
import { calculateEuropeChances, type EuropeChances as Chances, type EuropePair } from '../../utils/europeChances';
import { localizeTeamName } from '../../utils/localize';
import { formatChance } from '../../utils/titleChances';
import { ChanceHeadline, ChanceSection, ChancesFailed, ChancesLoading, NextMatchTable, Places } from '../ChanceParts';
import PlayoffOpponents from './PlayoffOpponents';

const Enough = ({ chances }: { chances: Chances }) => (
    <ChanceSection title="İlk 24 için kaç puan yeter?" note={`Şu an ${chances.points} puandayız, ${chances.ownRemaining} maç kaldı`}>
        <ul className="mt-3 space-y-2">
            {chances.enough.map(({ points, top24 }) => {
                const safe = top24 > 0.99;
                return (
                    <li key={points} className={`grid grid-cols-[3.5rem_1fr_2.75rem] items-center gap-2 text-sm tabular-nums ${safe ? 'font-bold text-yellow-400' : 'text-slate-300'}`}>
                        <span>{points} puan</span>
                        <span aria-hidden="true" className={`block h-1.5 rounded-full ${safe ? 'bg-yellow-400' : 'bg-slate-500'}`} style={{ width: `${top24 * 100}%` }} />
                        <span className="text-right">{formatChance(top24)}</span>
                    </li>
                );
            })}
        </ul>
    </ChanceSection>
);

/** Fenerbahçe's chances in the league phase of a European cup, counted on the phone from real results. */
const EuropeChances = ({ slug, rows, seasonStartYear }: { slug: string; rows: StandingsRow[]; seasonStartYear: number }) => {
    const [chances, setChances] = useState<Chances | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const count = async () => {
            setFailed(false);
            const [matches, previous] = await Promise.all([
                fetchLeagueFixtures(seasonStartYear, slug),
                fetchLeagueFixtures(seasonStartYear - 1, slug)
            ]);
            const result = matches && previous && await calculateEuropeChances(rows, matches, previous, () => cancelled);
            if (cancelled) return;
            setChances(result);
            setFailed(!result);
        };
        void count();
        return () => { cancelled = true; };
    }, [rows, seasonStartYear, slug]);

    if (failed) return <ChancesFailed />;
    if (!chances) return <ChancesLoading />;

    const { next } = chances;
    const toRow = (pair: EuropePair) => [pair.top24, pair.top8];
    return (
        <div className="px-4 pb-6 pt-5">
            <ChanceHeadline items={[['İlk 24 ihtimali', chances.now.top24], ['İlk 8 ihtimali', chances.now.top8]]} />
            {next && (
                <NextMatchTable
                    match={next.match}
                    isHome={next.isHome}
                    opponent={localizeTeamName((next.isHome ? next.match.away : next.match.home).name)}
                    columns={['İlk 24', 'İlk 8']}
                    results={[toRow(next.win), toRow(next.draw), toRow(next.loss)]}
                />
            )}
            {chances.ownRemaining > 0 && chances.enough.length > 0 && <Enough chances={chances} />}
            <PlayoffOpponents rows={rows} places={chances.places} />
            <Places places={chances.places} />
            <p className="mt-5 text-xs leading-5 text-slate-500">
                Kalan {chances.remaining} maç binlerce kez oynatılıp sayılıyor. Puan eşitse averaja, sonra atılan gole bakılır.
            </p>
        </div>
    );
};

export default EuropeChances;
