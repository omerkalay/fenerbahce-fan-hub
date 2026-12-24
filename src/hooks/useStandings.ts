import { useEffect, useState } from 'react';
import { fetchEspnStandings } from '../services/api';
import { readCachedStandings } from '../services/api/data-source';
import { useDataSource } from '../contexts/dataSourceContextDef';
import type { StandingsRow } from '../types';

interface StandingsState {
    rows: StandingsRow[];
    loading: boolean;
    error: string | null;
}

/** A league table from the source the admin picked. */
export const useStandings = (league: string, seasonStartYear: number, enabled = true): StandingsState => {
    const { modes } = useDataSource();
    const [state, setState] = useState<StandingsState>({ rows: [], loading: true, error: null });

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        const load = async () => {
            setState((current) => ({ ...current, loading: true, error: null }));
            const leagueId = league === 'superlig' ? 'super-lig' : 'europa-league';
            const data = modes.standings === 'cache'
                ? await readCachedStandings(seasonStartYear)
                : await fetchEspnStandings(leagueId, seasonStartYear);
            if (cancelled) return;
            setState((current) => (data?.rows
                ? { rows: data.rows, loading: false, error: null }
                : { ...current, loading: false, error: 'Puan durumu yüklenemedi' }));
        };
        void load();
        return () => { cancelled = true; };
    }, [enabled, league, modes.standings, seasonStartYear]);

    return state;
};
