import { useEffect, useState } from 'react';
import { fetchLeagueFixtures } from '../../services/api';
import type { StandingsRow } from '../../types';
import { calculateEuropeChances, type EuropeChances as Chances, type EuropePair } from '../../utils/europeChances';
import { localizeTeamName } from '../../utils/localize';
import { ChanceHeadline, ChanceSection, ChancesFailed, ChancesLoading, EnoughPoints, NextMatchTable, Places } from '../ChanceParts';
import EmptyState from './EmptyState';
import PlayoffOpponents from './PlayoffOpponents';

interface EuropeChancesProps {
    slug: string;
    rows: StandingsRow[];
    /** The table with today's scores, on a match day. */
    tableRows?: StandingsRow[];
    seasonStartYear: number;
}

/** Fenerbahçe's chances in the league phase of a European cup, counted on the phone from real results. */
const EuropeChances = ({ slug, rows, tableRows = rows, seasonStartYear }: EuropeChancesProps) => {
    const [chances, setChances] = useState<Chances | null>(null);
    const [failed, setFailed] = useState(false);
    const [finished, setFinished] = useState(false);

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
            setFinished(Boolean(matches?.every((match) => match.completed)));
            setChances(result);
            setFailed(!result);
        };
        void count();
        return () => { cancelled = true; };
    }, [rows, seasonStartYear, slug]);

    if (finished) return <EmptyState text="Lig aşaması bitti, hesaplanacak maç kalmadı." />;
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
            {chances.ownRemaining > 0 && chances.enough.length > 0 && (
                <EnoughPoints
                    title="İlk 24 için kaç puan yeter?"
                    points={chances.points}
                    ownRemaining={chances.ownRemaining}
                    totals={chances.enough.map(({ points, top24 }) => ({ points, chance: top24, isTop: top24 > 0.99 }))}
                />
            )}
            <PlayoffOpponents rows={tableRows} places={chances.places} />
            <Places places={chances.places} />
            <p className="mt-5 text-xs leading-5 text-slate-400">
                Kalan {chances.remaining} maç binlerce kez oynatılıp sayılıyor. Puan eşitse averaja, sonra atılan gole bakılır.
            </p>
        </div>
    );
};

export default EuropeChances;
