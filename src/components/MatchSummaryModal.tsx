import CloseButton from './CloseButton';
import MatchCardSheet from './MatchCardSheet';
import ShareCardButton from './ShareCardButton';
import ModalViewport from './ModalViewport';
import { useEffect, useMemo, useRef, useState, useEffectEvent } from 'react';
import PlayerButton from './player/PlayerButton';
import LiveMatchScore from './LiveMatchScore';
import { getCurrentSeasonStartYear } from '../utils/seasons';
import { Award } from 'lucide-react';
import { matchVenueName } from '../utils/matchVenue';
import { localizePlayerName } from '../utils/playerDisplay';
import type { EspnFixtureMatch, LiveMatchData, MatchSummaryData, MotmResultSummary } from '../types';

interface MatchSummaryModalProps {
    activeSummaryMatch: EspnFixtureMatch | null;
    activeSummaryData: MatchSummaryData | null;
    summaryLoading: boolean;
    summaryError: string | null;
    summaryHomeLogo: string | null;
    summaryAwayLogo: string | null;
    seasonStartYear?: number;
    motmResult?: MotmResultSummary | null;
    onClose: () => void;
}

function MatchSummaryModal({
    activeSummaryMatch,
    activeSummaryData,
    summaryLoading,
    summaryError,
    summaryHomeLogo,
    summaryAwayLogo,
    seasonStartYear,
    motmResult = null,
    onClose,
}: MatchSummaryModalProps) {
    const dialogRef = useRef<HTMLDivElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const [cardMatch, setCardMatch] = useState<LiveMatchData | null>(null);
    const visible = activeSummaryMatch !== null;
    const useSquadPhotos = seasonStartYear == null || seasonStartYear === getCurrentSeasonStartYear();

    const matchCenterData = useMemo<LiveMatchData | null>(() => {
        if (!activeSummaryMatch || !activeSummaryData) return null;

        return {
            matchId: activeSummaryMatch.id,
            matchState: 'post',
            statusDetail:
                activeSummaryData.statusDetail
                || activeSummaryMatch.status.detail
                || activeSummaryMatch.status.shortDetail
                || 'FT',
            displayClock: 'Maç Sonu',
            homeTeam: {
                id: activeSummaryData.homeTeam?.id ?? activeSummaryMatch.homeTeam.id ?? undefined,
                name: activeSummaryData.homeTeam?.name || activeSummaryMatch.homeTeam.name || 'Ev Sahibi',
                logo: summaryHomeLogo || undefined,
                score: String(activeSummaryData.homeTeam?.score ?? activeSummaryMatch.homeTeam.score ?? '0'),
            },
            awayTeam: {
                id: activeSummaryData.awayTeam?.id ?? activeSummaryMatch.awayTeam.id ?? undefined,
                name: activeSummaryData.awayTeam?.name || activeSummaryMatch.awayTeam.name || 'Deplasman',
                logo: summaryAwayLogo || undefined,
                score: String(activeSummaryData.awayTeam?.score ?? activeSummaryMatch.awayTeam.score ?? '0'),
            },
            events: activeSummaryData.events ?? [],
            stats: (activeSummaryData.stats ?? []).map((stat) => ({
                ...stat,
                name: stat.name || stat.key || '',
            })),
            lineups: activeSummaryData.lineups ?? null,
            shots: activeSummaryData.shots ?? null,
            leaders: activeSummaryData.leaders ?? null,
            shootout: activeSummaryData.shootout ?? null,
        };
    }, [activeSummaryData, activeSummaryMatch, summaryAwayLogo, summaryHomeLogo]);

    // The parent re-renders with every live update; that must not move the focus again.
    const closeFromKeyboard = useEffectEvent(() => onClose());

    useEffect(() => {
        if (!visible) return;
        const previouslyFocused = document.activeElement as HTMLElement | null;
        closeButtonRef.current?.focus();

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeFromKeyboard();
                return;
            }

            if (event.key !== 'Tab' || !dialogRef.current) return;
            const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
            ));
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];

            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            previouslyFocused?.focus();
        };
    }, [visible]);

    if (!activeSummaryMatch) return null;

    const venueName = matchVenueName(activeSummaryMatch);
    const kickoffDate = new Date(activeSummaryMatch.date);
    const kickoff = [
        kickoffDate.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        activeSummaryMatch.timeValid && kickoffDate.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
    ].filter(Boolean).join(', ');

    return (
        <ModalViewport
            onClose={onClose}
            className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/80 sm:items-center sm:p-5"
            onMouseDown={onClose}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="finished-match-dialog-title"
                className="live-match-dialog flex h-[96dvh] sm:h-[calc(100dvh-2.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-2xl"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <header className="live-match-dialog-header flex shrink-0 items-center justify-between bg-[var(--app-surface)] py-2 pl-4 pr-2">
                    <h2 id="finished-match-dialog-title" className="truncate text-lg font-bold text-[var(--app-text)]">Maç Merkezi</h2>
                    <div className="flex items-center">
                        {!summaryLoading && matchCenterData && <ShareCardButton onClick={() => setCardMatch(matchCenterData)} />}
                        <CloseButton ref={closeButtonRef} onClick={onClose} label="Maç merkezini kapat" />
                    </div>
                </header>

                <div data-scroll-area className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
                    {summaryLoading && (
                        <div className="space-y-4 p-4 animate-pulse" aria-label="Maç özeti yükleniyor">
                            <div className="h-56 rounded-2xl bg-white/5" />
                            <div className="h-40 rounded-2xl bg-white/5" />
                        </div>
                    )}

                    {!summaryLoading && summaryError && (
                        <div className="m-4 rounded-2xl border border-rose-400/20 bg-rose-500/10 p-4 text-sm text-rose-200">
                            {summaryError}
                        </div>
                    )}

                    {!summaryLoading && (
                        <p className="px-4 pb-3 text-center text-xs text-slate-400">
                            {kickoff}
                            {venueName && <span className="block">{venueName}</span>}
                        </p>
                    )}

                    {!summaryLoading && motmResult?.winnerName && (
                        <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3">
                            <Award className="h-5 w-5 shrink-0 text-yellow-400" aria-hidden="true" />
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-400">Maçın Oyuncusu</p>
                                <p className="truncate text-sm font-bold text-white">
                                    <PlayerButton name={motmResult.winnerName} seasonStartYear={seasonStartYear}>{localizePlayerName(motmResult.winnerName)}</PlayerButton>
                                </p>
                                <p className="mt-0.5 text-xs text-slate-400">fbhub taraftarlarının oylarıyla</p>
                            </div>
                        </div>
                    )}

                    {!summaryLoading && !summaryError && matchCenterData && (
                        <LiveMatchScore
                            data={matchCenterData}
                            useSquadPhotos={useSquadPhotos}
                            initialSection="stats"
                        />
                    )}
                </div>
                {cardMatch && cardMatch === matchCenterData && (
                    <MatchCardSheet
                        match={cardMatch}
                        competition={activeSummaryMatch.competitionLabel || activeSummaryMatch.competitionName}
                        kickoffAt={new Date(activeSummaryMatch.date).getTime()}
                        useSquadPhotos={useSquadPhotos}
                        onClose={() => setCardMatch(null)}
                    />
                )}
            </div>
        </ModalViewport>
    );
}

export default MatchSummaryModal;
