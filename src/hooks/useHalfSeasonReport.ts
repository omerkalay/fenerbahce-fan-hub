import { useEffect, useState } from 'react';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { fetchPlayerDirectory, fetchSeasonPlayerData, fetchSeasonStats } from '../services/api';
import { isCompleteFixtureList } from '../utils/savedData';
import { buildHalfSeasonReport, type HalfSeasonReport } from '../utils/seasonReport';
import { loadFixtureList } from './useFixtureData';
import type { Player } from '../types';

export type HalfSeasonReportState =
    | { state: 'loading' | 'error' }
    | { state: 'ready'; report: HalfSeasonReport; squad: Player[] };

/** Loads the report when it is opened, from data the other pages already use. */
export const useHalfSeasonReport = (seasonStartYear: number): HalfSeasonReportState => {
    const { modes } = useDataSource();
    const [result, setResult] = useState<HalfSeasonReportState>({ state: 'loading' });

    useEffect(() => {
        let active = true;
        setResult({ state: 'loading' });
        const load = async (): Promise<HalfSeasonReportState> => {
            const [fixtures, season, stats, squad] = await Promise.all([
                loadFixtureList(seasonStartYear, modes.fixtures === 'cache', false),
                // Without these only the pages about players are missing.
                fetchSeasonPlayerData(seasonStartYear).catch(() => null),
                fetchSeasonStats(seasonStartYear, modes.statistics).catch(() => []),
                fetchPlayerDirectory().catch(() => [])
            ]);
            // A list with a missing competition would show wrong totals.
            if (!fixtures || !isCompleteFixtureList(fixtures)) return { state: 'error' };
            const report = buildHalfSeasonReport(fixtures.matches, season?.matches ?? {}, stats, seasonStartYear);
            return report ? { state: 'ready', report, squad } : { state: 'error' };
        };
        load().catch((error): HalfSeasonReportState => {
            console.error('The half-season report could not be loaded:', error);
            return { state: 'error' };
        }).then((next) => {
            if (active) setResult(next);
        });
        return () => {
            active = false;
        };
    }, [modes.fixtures, modes.statistics, seasonStartYear]);

    return result;
};
