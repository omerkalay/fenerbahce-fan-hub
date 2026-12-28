import { useEffect, useRef, useState } from 'react';
import { fetchMatchSummary } from '../services/api';
import type { FixtureMatch, MatchSummaryData } from '../types';
import useBodyScrollLock from './useBodyScrollLock';

/** The finished match whose details are open, in the shape MatchSummaryModal takes. */
export function useMatchSummary() {
    const [activeSummaryMatch, setActiveSummaryMatch] = useState<FixtureMatch | null>(null);
    const [activeSummaryData, setActiveSummaryData] = useState<MatchSummaryData | null>(null);
    const [summaryLoading, setSummaryLoading] = useState<boolean>(false);
    const [summaryError, setSummaryError] = useState<string | null>(null);
    const summaryRequestRef = useRef(0);

    useEffect(() => () => { summaryRequestRef.current += 1; }, []);

    useBodyScrollLock(activeSummaryMatch !== null);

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

    return {
        activeSummaryMatch,
        activeSummaryData,
        summaryLoading,
        summaryError,
        summaryHomeLogo: activeSummaryData?.homeTeam?.logo || activeSummaryMatch?.homeTeam?.logo || null,
        summaryAwayLogo: activeSummaryData?.awayTeam?.logo || activeSummaryMatch?.awayTeam?.logo || null,
        openSummaryModal,
        closeSummaryModal,
    };
}
