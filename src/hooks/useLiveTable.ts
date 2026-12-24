import { useEffect, useMemo, useState } from 'react';
import { fetchLeagueFixtures, fetchTodaysLeagueMatches } from '../services/api';
import { buildLiveTable, getLiveScores, getNextPollDelay, isRecentMatch, type LiveTable } from '../utils/liveTable';
import type { LeagueMatch, LiveLeagueMatch, LiveStandings, StandingsRow } from '../types';

const RETRY_MS = 60_000;

/** Today's matches of one ESPN league, read again while any of them is on. */
export const useTodaysMatches = (slug: string, enabled: boolean): LiveLeagueMatch[] => {
    const [state, setState] = useState<{ slug: string; matches: LiveLeagueMatch[] }>({ slug, matches: [] });

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;
        let loading = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const poll = async () => {
            clearTimeout(timer);
            if (cancelled || loading || document.visibilityState === 'hidden') return;
            loading = true;
            const matches = await fetchTodaysLeagueMatches(slug);
            loading = false;
            if (cancelled) return;
            // A failed read keeps the last scores and tries again.
            if (matches) setState({ slug, matches });
            const delay = matches ? getNextPollDelay(matches) : RETRY_MS;
            if (delay !== null) timer = setTimeout(() => { void poll(); }, delay);
        };
        const handleResume = () => { void poll(); };

        void poll();
        document.addEventListener('visibilitychange', handleResume);
        window.addEventListener('online', handleResume);
        return () => {
            cancelled = true;
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', handleResume);
            window.removeEventListener('online', handleResume);
        };
    }, [enabled, slug]);

    return useMemo(() => (enabled && state.slug === slug ? state.matches : []), [enabled, slug, state]);
};

/** The league table with today's scores in it; null when no match is on or has just ended. */
export const useLiveTable = (
    slug: string,
    seasonStartYear: number,
    today: LiveLeagueMatch[],
    officialRows: StandingsRow[]
): { table: LiveTable | null; standings: LiveStandings | null } => {
    const [season, setSeason] = useState<{ key: string; matches: LeagueMatch[] } | null>(null);
    const key = `${slug}:${seasonStartYear}`;
    const active = useMemo(() => today.some((match) => isRecentMatch(match)), [today]);

    // The season list is large, so it is only read once a match is on.
    useEffect(() => {
        if (!active) return;
        let cancelled = false;
        void fetchLeagueFixtures(seasonStartYear, slug).then((matches) => {
            if (!cancelled && matches) setSeason({ key, matches });
        });
        return () => { cancelled = true; };
    }, [active, key, seasonStartYear, slug]);

    return useMemo(() => {
        const table = active && season?.key === key ? buildLiveTable(officialRows, season.matches, today) : null;
        return {
            table,
            standings: table && {
                rows: table.now,
                live: today.some((match) => match.state === 'live'),
                scores: getLiveScores(today)
            }
        };
    }, [active, key, officialRows, season, today]);
};
