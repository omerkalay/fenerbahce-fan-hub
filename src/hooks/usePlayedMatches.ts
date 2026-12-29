import { useEffect, useMemo, useState } from 'react';
import { fetchLeagueFixtures } from '../services/api';
import type { LeagueMatch } from '../types';
import { getCurrentSeasonStartYear } from '../utils/seasons';
import { mergePlayedMatches } from '../utils/tableViews';
import { useTodaysMatches } from './useLiveTable';

/** Every match of a league season that has a score. The list is large, so it is only read once it is needed. */
export const usePlayedMatches = (slug: string, seasonStartYear: number, enabled: boolean): { played: LeagueMatch[] | null; failed: boolean } => {
    const [season, setSeason] = useState<{ year: number; matches: LeagueMatch[] | null } | null>(null);
    const today = useTodaysMatches(slug, enabled && seasonStartYear === getCurrentSeasonStartYear());

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        void fetchLeagueFixtures(seasonStartYear, slug).then((matches) => {
            if (!cancelled) setSeason({ year: seasonStartYear, matches });
        });
        return () => { cancelled = true; };
    }, [enabled, seasonStartYear, slug]);

    const loaded = season?.year === seasonStartYear ? season : null;
    const played = useMemo(() => (loaded?.matches ? mergePlayedMatches(loaded.matches, today) : null), [loaded, today]);
    return { played, failed: loaded !== null && loaded.matches === null };
};
