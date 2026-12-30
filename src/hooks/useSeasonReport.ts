import { useEffect, useState } from 'react';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { fetchEspnStandings, fetchPlayerDirectory, fetchSeasonPlayerData, fetchSeasonStats, fetchUefaJourneySummary } from '../services/api';
import { readCachedStandings } from '../services/api/data-source';
import { isCompleteFixtureList } from '../utils/savedData';
import {
    buildSeasonReport,
    buildSeasonSummary,
    groupAwards,
    type NamedCount,
    type SeasonReport,
    type SeasonReportKind,
    type SeasonSummary
} from '../utils/seasonReport';
import { loadFixtureList } from './useFixtureData';
import type { Player } from '../types';

export type SeasonReportState =
    | { state: 'loading' | 'error' }
    | { state: 'ready'; report: SeasonReport; squad: Player[]; summary: SeasonSummary | null; awards: NamedCount[] };

/** Loads the report when it is opened, from data the other pages already use. */
export const useSeasonReport = (seasonStartYear: number, kind: SeasonReportKind): SeasonReportState => {
    const { modes } = useDataSource();
    const [result, setResult] = useState<SeasonReportState>({ state: 'loading' });

    useEffect(() => {
        let active = true;
        setResult({ state: 'loading' });
        const load = async (): Promise<SeasonReportState> => {
            const full = kind === 'full';
            const isYear = kind === 'year';
            const [fixtures, season, stats, squad, table, journey, earlierFixtures, earlierSeason] = await Promise.all([
                loadFixtureList(seasonStartYear, modes.fixtures === 'cache', false),
                // Without these only the pages about players are missing.
                fetchSeasonPlayerData(seasonStartYear).catch(() => null),
                fetchSeasonStats(seasonStartYear, modes.statistics).catch(() => []),
                fetchPlayerDirectory().catch(() => []),
                full
                    ? (modes.standings === 'cache' ? readCachedStandings(seasonStartYear) : fetchEspnStandings('super-lig', seasonStartYear)).catch(() => null)
                    : null,
                full ? fetchUefaJourneySummary(seasonStartYear) : null,
                // A year begins with the second half of the season before.
                isYear ? loadFixtureList(seasonStartYear - 1, modes.fixtures === 'cache', false) : null,
                isYear ? fetchSeasonPlayerData(seasonStartYear - 1).catch(() => null) : null
            ]);
            // A list with a missing competition would show wrong totals.
            if (!fixtures || !isCompleteFixtureList(fixtures)) return { state: 'error' };
            if (isYear && (!earlierFixtures || !isCompleteFixtureList(earlierFixtures))) return { state: 'error' };
            const report = buildSeasonReport(
                [...(earlierFixtures?.matches ?? []), ...fixtures.matches],
                { ...earlierSeason?.matches, ...season?.matches },
                stats,
                seasonStartYear,
                kind
            );
            if (!report) return { state: 'error' };
            return {
                state: 'ready',
                report,
                squad,
                summary: full ? buildSeasonSummary(fixtures.matches, table?.rows ?? [], journey) : null,
                awards: full ? groupAwards(season?.awards ?? []) : []
            };
        };
        load().catch((error): SeasonReportState => {
            console.error('The season report could not be loaded:', error);
            return { state: 'error' };
        }).then((next) => {
            if (active) setResult(next);
        });
        return () => {
            active = false;
        };
    }, [kind, modes.fixtures, modes.standings, modes.statistics, seasonStartYear]);

    return result;
};
