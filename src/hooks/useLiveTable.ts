import { useEffect, useMemo, useRef, useState } from 'react';
import { announceNewStandings } from '../utils/savedData';
import { fetchLeagueFixtures, fetchTodaysLeagueMatches } from '../services/api';
import { buildLiveTable, getLiveScores, getNextPollDelay, isBehind, isRecentMatch, type LiveTable } from '../utils/liveTable';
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

/**
 * The league table with today's scores in it; null when no match is on or has just ended.
 * The rows stay a little longer, until the official table has those matches too.
 */
export const useLiveTable = (
    slug: string,
    seasonStartYear: number,
    today: LiveLeagueMatch[],
    officialRows: StandingsRow[]
): { table: LiveTable | null; standings: LiveStandings | null } => {
    const [season, setSeason] = useState<{ key: string; matches: LeagueMatch[] } | null>(null);
    const key = `${slug}:${seasonStartYear}`;
    const active = useMemo(() => today.some((match) => isRecentMatch(match)), [today]);

    // Once the last match is over, and again when this table goes away, the official one has to hold the new points.
    const live = useMemo(() => today.some((match) => match.state === 'live'), [today]);
    const phase = live ? 2 : active ? 1 : 0;
    const lastPhaseRef = useRef(phase);
    useEffect(() => {
        const isNewlyOver = phase < lastPhaseRef.current;
        lastPhaseRef.current = phase;
        if (!isNewlyOver) return;
        // The matches behind the table go along, for the screens that count with both.
        void fetchLeagueFixtures(seasonStartYear, slug, { force: true });
        announceNewStandings();
    }, [phase, seasonStartYear, slug]);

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
        const table = season?.key === key ? buildLiveTable(officialRows, season.matches, today) : null;
        return {
            table: active ? table : null,
            standings: table && (active || isBehind(officialRows, table.now)) ? {
                rows: table.now,
                live: today.some((match) => match.state === 'live'),
                scores: getLiveScores(today)
            } : null
        };
    }, [active, key, officialRows, season, today]);
};
