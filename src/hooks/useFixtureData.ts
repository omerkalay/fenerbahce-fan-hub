import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchFenerbahceFixtures, fetchMatchSummary } from '../services/api';
import { useCooldown } from './useCooldown';
import useBodyScrollLock from './useBodyScrollLock';
import type { FixtureMatch, FixtureData, MatchSummaryData } from '../types';
import { getCurrentSeasonStartYear, getRecentSeasonOptions, isHistoricalSeason } from '../utils/seasons';

import { localizeTeamName } from '../utils/localize';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { readCachedFixtures } from '../services/api/data-source';

const getMatchTimestamp = (match: FixtureMatch): number => {
    const value = new Date(match?.date).getTime();
    return Number.isFinite(value) ? value : 0;
};

// ─── Hook ────────────────────────────────────────────────

export function useFixtureData() {
    const { modes } = useDataSource();
    const [fixtureData, setFixtureData] = useState<FixtureData | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [warning, setWarning] = useState<string | null>(null);
    const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
    const [activeSummaryMatch, setActiveSummaryMatch] = useState<FixtureMatch | null>(null);
    const [activeSummaryData, setActiveSummaryData] = useState<MatchSummaryData | null>(null);
    const [summaryLoading, setSummaryLoading] = useState<boolean>(false);
    const [summaryError, setSummaryError] = useState<string | null>(null);
    const summaryRequestRef = useRef(0);

    useEffect(() => () => { summaryRequestRef.current += 1; }, []);

    const [statusFilter, setStatusFilter] = useState<string>('upcoming');
    const [showFilters, setShowFilters] = useState<boolean>(false);
    const [searchTerm, setSearchTerm] = useState<string>('');
    const [venueFilter, setVenueFilter] = useState<string>('all');
    const [competitionFilter, setCompetitionFilter] = useState<string>('all');
    const nextMatchFocusRef = useRef<HTMLElement | null>(null);
    const [selectedSeasonStartYear, setSelectedSeasonStartYearState] = useState<number>(() => getCurrentSeasonStartYear());
    const seasonOptions = useMemo(() => getRecentSeasonOptions(), []);
    const historicalSeasonSelected = isHistoricalSeason(selectedSeasonStartYear);

    useBodyScrollLock(activeSummaryMatch !== null);

    const setSelectedSeasonStartYear = (seasonStartYear: number) => {
        setSelectedSeasonStartYearState(seasonStartYear);
        setStatusFilter(isHistoricalSeason(seasonStartYear) ? 'played' : 'upcoming');
        setSearchTerm('');
        setVenueFilter('all');
        setCompetitionFilter('all');
    };

    // Initial data load
    useEffect(() => {
        let isMounted = true;

        const loadFixtures = async () => {
            setLoading(true);
            setError(null);
            setWarning(null);

            const data = modes.fixtures === 'cache'
                ? await readCachedFixtures(selectedSeasonStartYear)
                : await fetchFenerbahceFixtures(selectedSeasonStartYear);
            if (!isMounted) return;

            if (!data || data.error) {
                setError('Fikstür verisi alınamadı. Lütfen tekrar dene.');
            }
            setWarning(data?.warning ?? null);

            setFixtureData(data);
            setLoading(false);
        };

        loadFixtures();

        return () => {
            isMounted = false;
        };
    }, [modes.fixtures, selectedSeasonStartYear]);

    const refreshAction = async () => {
        setError(null);
        setWarning(null);
        setIsRefreshing(true);
        const data = modes.fixtures === 'cache'
            ? await readCachedFixtures(selectedSeasonStartYear, true)
            : await fetchFenerbahceFixtures(selectedSeasonStartYear, { force: true });
        if (!data || data.error) {
            setError('Fikstür verisi alınamadı. Lütfen tekrar dene.');
        }
        setWarning(data?.warning ?? null);
        setFixtureData(data);
        setIsRefreshing(false);
    };

    const { execute: handleRefresh, isCoolingDown: isRefreshCoolingDown } = useCooldown(refreshAction, 5_000);

    // ─── Derived / filtered data ─────────────────────────

    const matches = useMemo(() => fixtureData?.matches ?? [], [fixtureData]);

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

    const statusFilteredMatches = useMemo(() => {
        if (statusFilter === 'played') return playedMatches;
        if (statusFilter === 'upcoming') return upcomingMatches;
        return [...upcomingMatches, ...playedMatches];
    }, [statusFilter, playedMatches, upcomingMatches]);

    const normalizedQuery = searchTerm.trim().toLocaleLowerCase('tr-TR');

    const filteredMatches = useMemo(() => {
        return statusFilteredMatches.filter((match) => {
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
        });
    }, [statusFilteredMatches, venueFilter, competitionFilter, normalizedQuery]);

    const allFilterPlayedMatches = useMemo(() => {
        if (statusFilter !== 'all') return [];
        return filteredMatches
            .filter((match) => match.status.completed || match.status.state === 'post')
            .sort((a, b) => getMatchTimestamp(a) - getMatchTimestamp(b));
    }, [statusFilter, filteredMatches]);

    const allFilterUpcomingMatches = useMemo(() => {
        if (statusFilter !== 'all') return [];
        return filteredMatches
            .filter((match) => !match.status.completed && match.status.state !== 'post')
            .sort((a, b) => getMatchTimestamp(a) - getMatchTimestamp(b));
    }, [statusFilter, filteredMatches]);

    const allFilterNextMatch = allFilterUpcomingMatches[0] ?? null;
    const allFilterLaterMatches = allFilterUpcomingMatches.slice(1);

    const activeAdvancedFilterCount = [
        venueFilter !== 'all',
        competitionFilter !== 'all'
    ].filter(Boolean).length;

    const clearAdvancedFilters = () => {
        setVenueFilter('all');
        setCompetitionFilter('all');
    };

    // ─── Summary modal ──────────────────────────────────

    const closeSummaryModal = () => {
        summaryRequestRef.current += 1;
        setActiveSummaryMatch(null);
        setActiveSummaryData(null);
        setSummaryLoading(false);
        setSummaryError(null);
    };

    const openSummaryModal = async (match: FixtureMatch) => {
        if (!match.summaryAvailable) return;
        const requestId = ++summaryRequestRef.current;
        setActiveSummaryMatch(match);
        setActiveSummaryData(null);
        setSummaryError(null);
        setSummaryLoading(true);

        const summary = await fetchMatchSummary(match.id).catch(() => null);
        if (requestId !== summaryRequestRef.current) return;
        if (summary) {
            setActiveSummaryData(summary);
        } else {
            setSummaryError('Bu maç için istatistik özeti henüz hazır değil.');
        }

        setSummaryLoading(false);
    };

    const summaryHomeLogo = activeSummaryData?.homeTeam?.logo || activeSummaryMatch?.homeTeam?.logo || null;
    const summaryAwayLogo = activeSummaryData?.awayTeam?.logo || activeSummaryMatch?.awayTeam?.logo || null;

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
        filteredMatches,
        allFilterPlayedMatches,
        allFilterUpcomingMatches,
        allFilterNextMatch,
        allFilterLaterMatches,
        nextMatchFocusRef,

        // Summary modal
        activeSummaryMatch,
        activeSummaryData,
        summaryLoading,
        summaryError,
        summaryHomeLogo,
        summaryAwayLogo,
        openSummaryModal,
        closeSummaryModal,
    };
}
