import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import { useEffect, useMemo, useRef, useState } from 'react';
import CustomStandings from './CustomStandings';
import LeagueRace from './LeagueRace';
import SeasonSelector from './SeasonSelector';
import { useSwipeNavigation } from '../hooks/useSwipeNavigation';
import { useCountryPoints } from '../hooks/useCountryPoints';
import { useLiveTable, useTodaysMatches } from '../hooks/useLiveTable';
import { fetchUefaJourney } from '../services/api';
import type { LiveStandings, StandingsRow, UefaJourneyPayload } from '../types';
import { slideIn } from '../utils/slideIn';
import { getCurrentSeasonStartYear, getRecentSeasonOptions } from '../utils/seasons';
import OfflineNotice from './OfflineNotice';
import CountryPointsView from './uefa/CountryPointsView';
import EmptyState from './uefa/EmptyState';
import UefaPathView from './uefa/UefaPathView';
import { UefaBracketView } from './UefaJourneyContent';
import type { ScoreEntries } from '../utils/leagueRace';

type StandingsLeague = 'superlig' | 'uefa';
type UefaTab = 'path' | 'standings' | 'bracket' | 'country';
type LeagueTab = 'standings' | 'fixtures' | 'whatIf';

const LEAGUE_TABS: Array<{ key: LeagueTab; label: string }> = [
    { key: 'standings', label: 'Puan Durumu' },
    { key: 'fixtures', label: 'Kalan Maçlar' },
    { key: 'whatIf', label: 'Ne Olursa' },
];

const NO_ROWS: StandingsRow[] = [];

interface StandingsModalProps {
    visible: boolean;
    league: StandingsLeague | string;
    initialSeasonStartYear?: number;
    /** This season's Süper Lig table with today's running scores, while league matches are on. */
    liveStandings?: LiveStandings | null;
    onClose: () => void;
}

const StandingsModal: React.FC<StandingsModalProps> = ({ visible, league, initialSeasonStartYear, liveStandings = null, onClose }) => {
    const [selectedSeasonStartYear, setSelectedSeasonStartYear] = useState<number>(
        () => initialSeasonStartYear ?? getCurrentSeasonStartYear()
    );
    const [uefaData, setUefaData] = useState<UefaJourneyPayload | null>(null);
    const [uefaLoading, setUefaLoading] = useState(false);
    const [uefaError, setUefaError] = useState(false);
    const [activeUefaTab, setActiveUefaTab] = useState<UefaTab>('path');
    const [activeLeagueTab, setActiveLeagueTab] = useState<LeagueTab>('standings');
    const [raceEntries, setRaceEntries] = useState<ScoreEntries>({});
    const seasonOptions = useMemo(() => getRecentSeasonOptions(), []);

    useEffect(() => {
        if (visible) {
            setSelectedSeasonStartYear(initialSeasonStartYear ?? getCurrentSeasonStartYear());
        }
    }, [initialSeasonStartYear, visible]);

    useEffect(() => {
        if (!visible || league !== 'uefa') return;
        let cancelled = false;
        setUefaLoading(true);
        setUefaError(false);
        setUefaData(null);

        fetchUefaJourney(selectedSeasonStartYear).then((data) => {
            if (cancelled) return;
            setUefaData(data);
            setUefaError(!data);
            if (data?.participation?.state === 'league_phase' && data.standings) {
                setActiveUefaTab('standings');
            } else {
                setActiveUefaTab('path');
            }
            setUefaLoading(false);
        });

        return () => { cancelled = true; };
    }, [league, selectedSeasonStartYear, visible]);

    const isUefa = league === 'uefa';
    const countryPoints = useCountryPoints(visible && isUefa, selectedSeasonStartYear);
    const competition = uefaData?.participation?.competition;
    const qualifier = uefaData?.participation?.qualifier;
    const isCurrentSeason = selectedSeasonStartYear === getCurrentSeasonStartYear();
    const uefaSlug = competition?.mainSlug ?? '';
    const uefaMatches = useTodaysMatches(uefaSlug, visible && isUefa && isCurrentSeason && uefaSlug !== '');
    const { standings: liveUefa } = useLiveTable(
        uefaSlug, selectedSeasonStartYear, uefaMatches, uefaData?.standings?.rows ?? NO_ROWS
    );
    const shownLive = isUefa ? liveUefa : isCurrentSeason ? liveStandings : null;
    const liveNote = shownLive?.live && (isUefa ? activeUefaTab : activeLeagueTab) === 'standings' ? 'şu anki skorlarla' : null;
    const modalTitle = isUefa
        ? competition?.name || 'Avrupa Yolculuğu'
        : 'Süper Lig Puan Durumu';
    const modalSubtitle = isUefa
        ? [competition ? null : qualifier?.qualifierName, uefaData?.participation.phaseLabel, liveNote]
            .filter(Boolean)
            .join(' · ')
        : liveNote && 'Şu anki skorlarla';
    const uefaTabs = useMemo(() => {
        const tabs: Array<{ key: UefaTab; label: string }> = [
            { key: 'path', label: "Fener’in Yolu" },
        ];
        if (uefaData?.standings) tabs.push({ key: 'standings', label: 'Puan Durumu' });
        if (uefaData?.participation.competition) tabs.push({ key: 'bracket', label: 'Turnuva Ağacı' });
        if (countryPoints) tabs.push({ key: 'country', label: 'Ülke Puanı' });
        return tabs;
    }, [uefaData, countryPoints]);
    // Finished seasons have nothing left to play, so they keep the plain table.
    const hasLeagueRace = !isUefa && isCurrentSeason;
    const leagueTab: LeagueTab = hasLeagueRace ? activeLeagueTab : 'standings';
    const tabs = isUefa
        ? uefaTabs.map((tab) => ({ ...tab, active: activeUefaTab === tab.key, open: () => setActiveUefaTab(tab.key) }))
        : LEAGUE_TABS.map((tab) => ({ ...tab, active: leagueTab === tab.key, open: () => setActiveLeagueTab(tab.key) }));
    const hasTabs = isUefa ? !uefaLoading && uefaData !== null : hasLeagueRace;
    const contentRef = useRef<HTMLDivElement>(null);

    useSwipeNavigation(contentRef, (step) => {
        const next = tabs[tabs.findIndex((tab) => tab.active) + step];
        if (!next) return false;
        next.open();
        contentRef.current?.scrollTo?.({ top: 0 });
        slideIn(contentRef.current, step);
        return true;
    }, visible && hasTabs);

    if (!visible) return null;

    return (
        <ModalViewport
            className={`fixed inset-0 z-[100] flex items-center justify-center animate-fadeIn ${isUefa ? 'bg-[var(--app-surface)] p-0 sm:bg-black/70 sm:p-4 sm:backdrop-blur-sm' : 'bg-black/70 p-4 backdrop-blur-sm'}`}
            onClick={onClose}
        >
            <div
                className={`standings-dialog-surface relative flex w-full flex-col overflow-hidden animate-slideUp ${isUefa
                    ? 'h-[100dvh] sm:border sm:h-[90vh] sm:max-w-7xl sm:rounded-2xl'
                    : 'max-h-[88vh] max-w-2xl border rounded-2xl'
                }`}
                data-testid="standings-modal-surface"
                data-mobile-layout={isUefa ? 'fullscreen' : 'compact'}
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
            >
                <div className={`flex shrink-0 items-start justify-between gap-3 border-b border-white/10 ${isUefa
                    ? 'px-4 pb-3 pt-4 sm:p-4'
                    : 'p-4'
                }`}>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-white">{modalTitle}</p>
                        {modalSubtitle && (
                            <p className="mt-0.5 truncate text-[11px] text-slate-400">{modalSubtitle}</p>
                        )}
                        <SeasonSelector
                            value={selectedSeasonStartYear}
                            options={seasonOptions}
                            onChange={setSelectedSeasonStartYear}
                            className="mt-2"
                        />
                    </div>
                    <CloseButton onClick={onClose} className="-mr-2" />
                </div>

                {hasTabs && (
                    <nav className="flex shrink-0 gap-5 overflow-x-auto border-b border-white/10 px-4" aria-label={isUefa ? 'Avrupa yolculuğu bölümleri' : 'Süper Lig bölümleri'}>
                        {tabs.map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={tab.open}
                                aria-pressed={tab.active}
                                className={`shrink-0 border-b-2 pb-3 pt-3 text-xs font-semibold transition-colors focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 ${
                                    tab.active
                                        ? 'border-yellow-400 text-white'
                                        : 'border-transparent text-slate-500 hover:text-slate-300'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </nav>
                )}

                <OfflineNotice resources={isUefa ? [] : ['standings']} className="shrink-0 pt-3.5" />

                <div ref={contentRef} className={`min-h-0 w-full flex-1 [touch-action:pan-y_pinch-zoom] ${isUefa && activeUefaTab === 'bracket' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
                    {!isUefa && leagueTab === 'standings' && (
                        <CustomStandings
                            league="superlig"
                            seasonStartYear={selectedSeasonStartYear}
                            standingsData={shownLive ? { id: 'super-lig', name: 'Trendyol Süper Lig', rows: shownLive.rows } : undefined}
                            liveScores={shownLive?.scores}
                        />
                    )}
                    {!isUefa && leagueTab !== 'standings' && (
                        <LeagueRace
                            view={leagueTab}
                            seasonStartYear={selectedSeasonStartYear}
                            entries={raceEntries}
                            onEntriesChange={setRaceEntries}
                        />
                    )}
                    {isUefa && uefaLoading && (
                        <div className="flex h-64 items-center justify-center">
                            <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-yellow-400" />
                        </div>
                    )}
                    {isUefa && !uefaLoading && uefaError && (
                        <EmptyState text="Avrupa verileri şu anda yüklenemedi. Biraz sonra tekrar deneyebilirsin." />
                    )}
                    {isUefa && !uefaLoading && uefaData?.participation.state === 'not_participating' && activeUefaTab !== 'country' && (
                        <EmptyState text="Bu sezonda Fenerbahçe’nin Avrupa maçı bulunamadı." />
                    )}
                    {isUefa && !uefaLoading && uefaData && uefaData.participation.state !== 'not_participating' && activeUefaTab === 'path' && (
                        <UefaPathView stages={uefaData.fenerPath} />
                    )}
                    {isUefa && !uefaLoading && uefaData && activeUefaTab === 'standings' && (
                        <CustomStandings
                            league="uefa"
                            seasonStartYear={selectedSeasonStartYear}
                            standingsData={uefaData.standings && liveUefa ? { ...uefaData.standings, rows: liveUefa.rows } : uefaData.standings}
                            liveScores={liveUefa?.scores}
                        />
                    )}
                    {isUefa && !uefaLoading && uefaData && activeUefaTab === 'bracket' && (
                        <UefaBracketView bracket={uefaData.bracket} />
                    )}
                    {isUefa && !uefaLoading && uefaData && activeUefaTab === 'country' && countryPoints && (
                        <CountryPointsView points={countryPoints} />
                    )}
                </div>
            </div>
        </ModalViewport>
    );
};

export default StandingsModal;
