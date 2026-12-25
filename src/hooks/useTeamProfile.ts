import { useEffect, useMemo, useState } from 'react';
import { fetchLeagueFixtures } from '../services/api';
import { useTodaysMatches } from './useLiveTable';
import { buildTeamProfile, type TeamProfile } from '../utils/teamProfile';
import { getCurrentSeasonStartYear } from '../utils/seasons';
import type { LeagueMatch } from '../types';

/** The season list is large, so it is only read once a team is opened. */
export const useTeamProfile = (slug: string, seasonStartYear: number, teamId: string): { profile: TeamProfile | null; failed: boolean } => {
    const [season, setSeason] = useState<LeagueMatch[] | null>(null);
    const [failed, setFailed] = useState(false);
    const today = useTodaysMatches(slug, seasonStartYear === getCurrentSeasonStartYear());

    useEffect(() => {
        let cancelled = false;
        void fetchLeagueFixtures(seasonStartYear, slug).then((matches) => {
            if (cancelled) return;
            setSeason(matches);
            setFailed(matches === null);
        });
        return () => { cancelled = true; };
    }, [seasonStartYear, slug]);

    const profile = useMemo(() => (season ? buildTeamProfile(season, today, teamId) : null), [season, teamId, today]);
    return { profile, failed };
};
