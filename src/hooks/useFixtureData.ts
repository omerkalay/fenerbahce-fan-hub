import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchFenerbahceFixtures } from '../services/api';
import { useCooldown } from './useCooldown';
import { useMatchSummary } from './useMatchSummary';
import type { FixtureMatch, FixtureData, LiveMatchData } from '../types';
import { getCurrentSeasonStartYear, getRecentSeasonOptions, isHistoricalSeason } from '../utils/seasons';

import { localizeTeamName } from '../utils/localize';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { readCachedFixtures } from '../services/api/data-source';
import { isCompleteFixtureList, readSaved, refreshSaved } from '../utils/savedData';
import useRetryCount from './useRetryCount';

const getMatchTimestamp = (match: FixtureMatch): number => {
    const value = new Date(match?.date).getTime();
    return Number.isFinite(value) ? value : 0;
};

/** ESPN and SofaScore give one match different ids, and Fenerbahçe never play twice in this time. */
const SAME_MATCH_MS = 12 * 60 * 60 * 1000;

const isPlayedAt = (match: FixtureMatch, kickoffMs: number): boolean => (
    Math.abs(Date.parse(match.date) - kickoffMs) < SAME_MATCH_MS
);

export const isMatchAt = (match: FixtureMatch, kickoffMs: number): boolean => (
    !match.status.completed && isPlayedAt(match, kickoffMs)
);

/**
 * The list is read once per visit, so the match being played takes its score from
 * the home screen's card, and keeps the result after the whistle. A result that is
 * corrected after the list was read comes from there too.
 */
export const withLiveScore = (match: FixtureMatch, live: LiveMatchData): FixtureMatch => {
    const isOver = live.matchState === 'post';
    const score = { home: live.homeTeam?.score ?? '0', away: live.awayTeam?.score ?? '0' };
    // The card can end a shootout without its kicks, which the list may know.
    const isSameResult = match.status.completed
        && String(match.homeTeam.score) === String(score.home) && String(match.awayTeam.score) === String(score.away);
    const shootout = live.shootout ? { home: live.shootout.home, away: live.shootout.away } : isSameResult ? match.shootout ?? null : null;
    return {
        ...match,
        status: { ...match.status, state: live.matchState ?? 'in', ...(isOver ? { completed: true } : {}) },
        homeTeam: { ...match.homeTeam, score: score.home },
        awayTeam: { ...match.awayTeam, score: score.away },
        ...(isOver ? { shootout } : {})
    };
};

const readSavedFixtures = (seasonStartYear: number) => (
    isHistoricalSeason(seasonStartYear) ? null : readSaved<FixtureData>('fixtures', seasonStartYear)
);

/** The fresh list; when it can't be loaded in full, the last full one saved on this device. */
export const loadFixtureList = async (seasonStartYear: number, useSnapshot: boolean, force: boolean): Promise<FixtureData | null> => {
    const load = () => (useSnapshot
        ? readCachedFixtures(seasonStartYear, force)
        : fetchFenerbahceFixtures(seasonStartYear, { force }));
    if (isHistoricalSeason(seasonStartYear)) return load();
    const { data, fresh } = await refreshSaved('fixtures', load, { season: seasonStartYear, isGood: isCompleteFixtureList });
    return fresh ? data : readSavedFixtures(seasonStartYear) ?? data;
};

// ─── Hook ────────────────────────────────────────────────

export function useFixtureData(liveMatch: LiveMatchData | null = null, kickoffMs: number | null = null) {
    const { modes } = useDataSource();
    const retryCount = useRetryCount();
    const [fixtureData, setFixtureData] = useState<FixtureData | null>(() => readSavedFixtures(getCurrentSeasonStartYear()));
    const [loading, setLoading] = useState<boolean>(fixtureData === null);
    const [error, setError] = useState<string | null>(null);
    const [warning, setWarning] = useState<string | null>(null);
    const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
    const summary = useMatchSummary();

    const [statusFilter, setStatusFilter] = useState<string>('upcoming');
    const [showFilters, setShowFilters] = useState<boolean>(false);
    const [searchTerm, setSearchTerm] = useState<string>('');
    const [venueFilter, setVenueFilter] = useState<string>('all');
    const [competitionFilter, setCompetitionFilter] = useState<string>('all');
    const [selectedSeasonStartYear, setSelectedSeasonStartYearState] = useState<number>(() => getCurrentSeasonStartYear());
    const seasonOptions = useMemo(() => getRecentSeasonOptions(), []);
    const historicalSeasonSelected = isHistoricalSeason(selectedSeasonStartYear);

    const setSelectedSeasonStartYear = (seasonStartYear: number) => {
        setSelectedSeasonStartYearState(seasonStartYear);
        setStatusFilter(isHistoricalSeason(seasonStartYear) ? 'played' : 'upcoming');
        setSearchTerm('');
        setVenueFilter('all');
        setCompetitionFilter('all');
    };

    // The list already on screen stays there while the tab, coming back into view, refreshes it.
    const shownListRef = useRef<string | null>(null);

    /** Only the last request for the season on screen may fill the list. */
    const requestRef = useRef(0);

    // Initial data load
    useEffect(() => {
        let isMounted = true;
        const listKey = `${modes.fixtures}-${selectedSeasonStartYear}`;
        requestRef.current += 1;
        const request = requestRef.current;
        setIsRefreshing(false);

        const loadFixtures = async () => {
            const saved = readSavedFixtures(selectedSeasonStartYear);
            if (saved) setFixtureData(saved);
            setLoading(!saved && shownListRef.current !== listKey);
            setError(null);
            setWarning(null);

            const data = await loadFixtureList(selectedSeasonStartYear, modes.fixtures === 'cache', false);
            if (!isMounted || request !== requestRef.current) return;

            const failed = !data || Boolean(data.error);
            // A past season has no saved copy, so the list on screen stays when it can't be read again.
            if (failed && shownListRef.current === listKey) {
                setLoading(false);
                return;
            }
            if (failed) {
                setError('Fikstür verisi alınamadı. Lütfen tekrar dene.');
            }
            setWarning(data?.warning ?? null);

            setFixtureData(data);
            shownListRef.current = failed ? null : listKey;
            setLoading(false);
        };

        loadFixtures();

        return () => {
            isMounted = false;
        };
    }, [modes.fixtures, retryCount, selectedSeasonStartYear]);

    const refreshAction = async () => {
        setError(null);
        setWarning(null);
        setIsRefreshing(true);
        requestRef.current += 1;
        const request = requestRef.current;
        const data = await loadFixtureList(selectedSeasonStartYear, modes.fixtures === 'cache', true);
        if (request !== requestRef.current) return;
        if (!data || data.error) {
            setError('Fikstür verisi alınamadı. Lütfen tekrar dene.');
        }
        setWarning(data?.warning ?? null);
        setFixtureData(data);
        setLoading(false);
        setIsRefreshing(false);
    };

    const { execute: handleRefresh, isCoolingDown: isRefreshCoolingDown } = useCooldown(refreshAction, 5_000);

    // ─── Derived / filtered data ─────────────────────────

    const matches = useMemo(() => {
        const listed = fixtureData?.matches ?? [];
        if (kickoffMs === null || (liveMatch?.matchState !== 'in' && liveMatch?.matchState !== 'post')) return listed;
        const isShown = liveMatch.matchState === 'post' ? isPlayedAt : isMatchAt;
        return listed.map((match) => (isShown(match, kickoffMs) ? withLiveScore(match, liveMatch) : match));
    }, [fixtureData, kickoffMs, liveMatch]);

    const playedMatches = useMemo(
        () => matches
            .filter((match) => match.status.completed || match.status.state === 'post')
            .sort((a, b) => getMatchTimestamp(b) - getMatchTimestamp(a)),
        [matches]
    );

    const upcomingMatches = useMemo(
        () => matches
            .filter((match) => !match.status.completed && match.status.state !== 'post')
            .sort((a, b) => getMatchTimestamp(a) - getMatchTimestamp(b)),
        [matches]
    );

    useEffect(() => {
        if (!loading && fixtureData && statusFilter === 'upcoming' && upcomingMatches.length === 0 && playedMatches.length > 0) {
            setStatusFilter('played');
        }
    }, [loading, fixtureData, statusFilter, upcomingMatches.length, playedMatches.length]);

    const normalizedQuery = searchTerm.trim().toLocaleLowerCase('tr-TR');

    /** The list behind each status tab, all with the same filters. */
    const lists = useMemo(() => {
        const matchesFilters = (match: FixtureMatch) => {
            if (venueFilter === 'home' && !match.isFbHome) return false;
            if (venueFilter === 'away' && match.isFbHome) return false;

            if (competitionFilter !== 'all' && match.competitionGroup !== competitionFilter) {
                return false;
            }

            if (normalizedQuery) {
                const haystack = [
                    localizeTeamName(match.homeTeam?.name || ''),
                    localizeTeamName(match.homeTeam?.shortName || ''),
                    localizeTeamName(match.awayTeam?.name || ''),
                    localizeTeamName(match.awayTeam?.shortName || ''),
                    localizeTeamName(match.opponentTeam?.name || '')
                ]
                    .join(' ')
                    .toLocaleLowerCase('tr-TR');

                if (!haystack.includes(normalizedQuery)) {
                    return false;
                }
            }

            return true;
        };
        const upcoming = upcomingMatches.filter(matchesFilters);
        const played = playedMatches.filter(matchesFilters);
        return { upcoming, played, playedOldestFirst: [...played].reverse() };
    }, [upcomingMatches, playedMatches, venueFilter, competitionFilter, normalizedQuery]);

    const visibleMatchCount = (statusFilter === 'played' ? 0 : lists.upcoming.length)
        + (statusFilter === 'upcoming' ? 0 : lists.played.length);

    const activeAdvancedFilterCount = [
        venueFilter !== 'all',
        competitionFilter !== 'all'
    ].filter(Boolean).length;

    const clearAdvancedFilters = () => {
        setVenueFilter('all');
        setCompetitionFilter('all');
    };

    return {
        // Core data / loading
        loading,
        error,
        warning,
        isRefreshing,
        handleRefresh,
        isRefreshCoolingDown,
        selectedSeasonStartYear,
        setSelectedSeasonStartYear,
        seasonOptions,
        historicalSeasonSelected,
        hasUpcomingMatches: upcomingMatches.length > 0,

        // Filters
        statusFilter,
        setStatusFilter,
        showFilters,
        setShowFilters,
        searchTerm,
        setSearchTerm,
        venueFilter,
        setVenueFilter,
        competitionFilter,
        setCompetitionFilter,
        activeAdvancedFilterCount,
        clearAdvancedFilters,

        // Derived match lists
        lists,
        visibleMatchCount,

        // Summary modal
        ...summary,
    };
}
