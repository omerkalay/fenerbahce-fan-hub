import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { fetchEspnStandings } from '../services/api';
import { readCachedStandings } from '../services/api/data-source';
import { useDataSource } from '../contexts/dataSourceContextDef';
import type { StandingsData, StandingsRow } from '../types';
import { getStandingsRound, readSaved, refreshSaved, subscribeSavedData } from '../utils/savedData';
import { getCurrentSeasonStartYear } from '../utils/seasons';
import useRetryCount from './useRetryCount';

interface StandingsState {
    rows: StandingsRow[];
    loading: boolean;
    error: string | null;
}

/** A league table from the source the admin picked. */
export const useStandings = (league: string, seasonStartYear: number, enabled = true): StandingsState => {
    const { modes } = useDataSource();
    const retryCount = useRetryCount();
    const round = useSyncExternalStore(subscribeSavedData, getStandingsRound);
    const loadedRoundRef = useRef(round);
    // Only this season's league table is worth keeping on the device.
    const isSaved = league === 'superlig' && seasonStartYear === getCurrentSeasonStartYear();
    const [state, setState] = useState<StandingsState>(() => {
        const rows = isSaved ? readSaved<StandingsData>('standings', seasonStartYear)?.rows ?? [] : [];
        return { rows, loading: rows.length === 0, error: null };
    });

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        const force = loadedRoundRef.current !== round;
        loadedRoundRef.current = round;
        const load = async () => {
            const saved = isSaved ? readSaved<StandingsData>('standings', seasonStartYear) : null;
            setState((current) => (saved
                ? { rows: saved.rows, loading: false, error: null }
                : { ...current, loading: !force || current.rows.length === 0, error: null }));
            const leagueId = league === 'superlig' ? 'super-lig' : 'europa-league';
            const loadFresh = () => (modes.standings === 'cache'
                ? readCachedStandings(seasonStartYear, force)
                : fetchEspnStandings(leagueId, seasonStartYear, { force }));
            const result = isSaved
                ? await refreshSaved('standings', loadFresh, { season: seasonStartYear, isGood: ({ rows }) => rows?.length > 0 })
                : { data: await loadFresh(), fresh: true };
            const data = result.fresh ? result.data : saved ?? result.data;
            if (cancelled) return;
            setState((current) => (data?.rows
                ? { rows: data.rows, loading: false, error: null }
                : { ...current, loading: false, error: 'Puan durumu yüklenemedi' }));
        };
        void load();
        return () => { cancelled = true; };
    }, [enabled, isSaved, league, modes.standings, retryCount, round, seasonStartYear]);

    return state;
};
