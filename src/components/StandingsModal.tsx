import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import CustomStandings from './CustomStandings';
import LeagueRace from './LeagueRace';
import LeagueSquadValues from './LeagueSquadValues';
import SeasonSelector from './SeasonSelector';
import SwipePager from './SwipePager';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import { useSquadValues } from '../hooks/useSquadValues';
import { useCountryPoints } from '../hooks/useCountryPoints';
import { useLiveTable, useTodaysMatches } from '../hooks/useLiveTable';
import { fetchUefaJourney } from '../services/api';
import type { LiveStandings, StandingsRow, UefaJourneyPayload } from '../types';
import { rankLeagueClubs } from '../utils/marketValue';
import { getCurrentSeasonStartYear, getRecentSeasonOptions } from '../utils/seasons';
import OfflineNotice from './OfflineNotice';
import EmptyState from './uefa/EmptyState';
import EuropeChances from './uefa/EuropeChances';
import WeekMatches from './WeekMatches';
import UefaPathView from './uefa/UefaPathView';
import UefaPointsView from './uefa/UefaPointsView';
import { UefaBracketView } from './UefaJourneyContent';
import type { ScoreEntries } from '../utils/leagueRace';

type StandingsLeague = 'superlig' | 'uefa';
type UefaTab = 'path' | 'standings' | 'chances' | 'bracket' | 'country';
export type LeagueTab = 'standings' | 'week' | 'fixtures' | 'whatIf' | 'chances' | 'values';

const LEAGUE_TABS: Array<{ key: LeagueTab; label: string }> = [
    { key: 'standings', label: 'Puan Durumu' },
    { key: 'week', label: 'Haftanın Maçları' },
    { key: 'fixtures', label: 'Kalan Maçlar' },
    { key: 'whatIf', label: 'Ne Olursa' },
    { key: 'chances', label: 'Şansımız' },
    { key: 'values', label: 'Kadro Değeri' },
];

const NO_ROWS: StandingsRow[] = [];

interface StandingsModalProps {
    visible: boolean;
    league: StandingsLeague | string;
    initialSeasonStartYear?: number;
    /** The Süper Lig tab to open with; without it the one used last stays. */
    initialLeagueTab?: LeagueTab;
    /** This season's Süper Lig table with today's running scores, while league matches are on. */
    liveStandings?: LiveStandings | null;
    onClose: () => void;
}

const StandingsModal: React.FC<StandingsModalProps> = ({ visible, league, initialSeasonStartYear, initialLeagueTab, liveStandings = null, onClose }) => {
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
        if (visible && initialLeagueTab) setActiveLeagueTab(initialLeagueTab);
    }, [initialLeagueTab, visible]);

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
        ? competition?.shortName || 'Avrupa Yolculuğu'
        : 'Süper Lig';
    const modalSubtitle = isUefa
        ? [competition ? null : qualifier?.qualifierName, uefaData?.participation.phaseLabel, liveNote]
            .filter(Boolean)
            .join(' · ')
        : liveNote && 'Şu anki skorlarla';
    // Only a running league phase has places to count. The state stays 'league_phase' after our last match there, until ESPN lists our first knockout tie.
    const leaguePhaseOver = uefaData?.fenerPath.some((stage) => stage.key === 'league-phase' && stage.status === 'completed');
    const hasEuropeChances = isCurrentSeason && uefaSlug !== '' && uefaData?.participation.state === 'league_phase' && !leaguePhaseOver && Boolean(uefaData.standings);
    const uefaTabs = useMemo(() => {
        const tabs: Array<{ key: UefaTab; label: string }> = [
            { key: 'path', label: "Fener’in Yolu" },
        ];
        if (uefaData?.standings) tabs.push({ key: 'standings', label: 'Puan Durumu' });
        if (hasEuropeChances) tabs.push({ key: 'chances', label: 'Şansımız' });
        if (uefaData?.participation.competition) tabs.push({ key: 'bracket', label: 'Turnuva Ağacı' });
        if (countryPoints) tabs.push({ key: 'country', label: 'UEFA Puanı' });
        return tabs;
    }, [uefaData, countryPoints, hasEuropeChances]);
    // Finished seasons have nothing left to play, so they keep the plain table.
    const hasLeagueRace = !isUefa && isCurrentSeason;
    const squadValues = useSquadValues(visible && hasLeagueRace);
    const valuedClubs = useMemo(() => rankLeagueClubs(squadValues), [squadValues]);
    const leagueTabs = LEAGUE_TABS.filter((tab) => tab.key !== 'values' || valuedClubs.length > 0);
    const leagueTab: LeagueTab = hasLeagueRace && leagueTabs.some((tab) => tab.key === activeLeagueTab) ? activeLeagueTab : 'standings';
    const hasTabs = isUefa ? !uefaLoading && uefaData !== null : hasLeagueRace;
    const tabs: Array<{ key: UefaTab | LeagueTab; label: string }> = isUefa ? uefaTabs : hasLeagueRace ? leagueTabs : LEAGUE_TABS.slice(0, 1);
    const activeTab = isUefa ? activeUefaTab : leagueTab;
    // While a swiped tab is still arriving, the tab row already shows where it goes.
    const [arrivingTab, setArrivingTab] = useState<string | null>(null);
    const shownTab = arrivingTab ?? activeTab;
    const openTab = (key: string) => {
        if (isUefa) setActiveUefaTab(key as UefaTab);
        else setActiveLeagueTab(key as LeagueTab);
        setArrivingTab(null);
    };

    const tabRowRef = useRef<HTMLElement>(null);
    useEffect(() => {
        const row = tabRowRef.current;
        const button = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (row && button) row.scrollTo?.({ left: button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
    }, [shownTab, hasTabs]);

    useBodyScrollLock(visible);
    if (!visible) return null;

    const renderTab = (key: UefaTab | LeagueTab): ReactNode => {
        if (!isUefa) {
            if (key === 'values') return <LeagueSquadValues clubs={valuedClubs} seasonStartYear={selectedSeasonStartYear} liveRows={shownLive?.rows} />;
            if (key === 'week') return <WeekMatches seasonStartYear={selectedSeasonStartYear} />;
            return key === 'standings' ? (
                <CustomStandings
                    league="superlig"
                    leagueSlug="tur.1"
                    leagueName="Süper Lig"
                    seasonStartYear={selectedSeasonStartYear}
                    standingsData={shownLive ? { id: 'super-lig', name: 'Trendyol Süper Lig', rows: shownLive.rows } : undefined}
                    liveScores={shownLive?.scores}
                />
            ) : (
                <LeagueRace
                    view={key as Exclude<LeagueTab, 'standings' | 'week' | 'values'>}
                    seasonStartYear={selectedSeasonStartYear}
                    entries={raceEntries}
                    onEntriesChange={setRaceEntries}
                />
            );
        }
        if (!uefaData) return null;
        if (key === 'country') return countryPoints && <UefaPointsView points={countryPoints} />;
        if (uefaData.participation.state === 'not_participating') {
            return <EmptyState text="Bu sezonda Fenerbahçe’nin Avrupa maçı bulunamadı." />;
        }
        if (key === 'path') return <UefaPathView stages={uefaData.fenerPath} />;
        if (key === 'chances') {
            return <EuropeChances slug={uefaSlug} rows={uefaData.standings?.rows ?? NO_ROWS} tableRows={liveUefa?.rows} seasonStartYear={selectedSeasonStartYear} />;
        }
        if (key === 'bracket') return <UefaBracketView bracket={uefaData.bracket} />;
        return (
            <CustomStandings
                league="uefa"
                leagueSlug={uefaSlug}
                leagueName={modalTitle}
                seasonStartYear={selectedSeasonStartYear}
                standingsData={uefaData.standings && liveUefa ? { ...uefaData.standings, rows: liveUefa.rows } : uefaData.standings}
                liveScores={liveUefa?.scores}
            />
        );
    };

    return (
        <ModalViewport
            onClose={onClose}
            className="fixed inset-0 z-[100] flex items-end justify-center animate-fadeIn bg-slate-950/80 sm:items-center sm:backdrop-blur-sm"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={modalTitle}
                className={`standings-dialog-surface relative flex h-[100dvh] w-full flex-col overflow-hidden animate-slideUp rounded-3xl border ${isUefa ? 'sm:h-[90vh] sm:max-w-7xl' : 'sm:h-auto sm:max-h-[88vh] sm:max-w-2xl'}`}
                data-testid="standings-modal-surface"
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
            >
                <div className="flex shrink-0 items-center gap-2 border-b border-white/10 px-4 pb-3 pt-4 sm:p-4">
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-bold text-white min-[380px]:text-lg large:text-base">{modalTitle}</p>
                        {modalSubtitle && (
                            <p className="mt-0.5 text-xs text-slate-400">{modalSubtitle}</p>
                        )}
                    </div>
                    <SeasonSelector
                        value={selectedSeasonStartYear}
                        options={seasonOptions}
                        onChange={setSelectedSeasonStartYear}
                        className="shrink-0"
                    />
                    <CloseButton onClick={onClose} className="-mr-2 shrink-0" />
                </div>

                {hasTabs && (
                    <nav ref={tabRowRef} className="no-scrollbar relative flex shrink-0 gap-5 overflow-x-auto border-b border-white/10 px-4" aria-label={isUefa ? 'Avrupa yolculuğu bölümleri' : 'Süper Lig bölümleri'}>
                        {tabs.map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => openTab(tab.key)}
                                aria-pressed={shownTab === tab.key}
                                className={`shrink-0 border-b-2 pb-3 pt-3 text-xs font-semibold transition-colors focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 ${
                                    shownTab === tab.key
                                        ? 'border-yellow-400 text-white'
                                        : 'border-transparent text-slate-400 hover:text-slate-300'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </nav>
                )}

                <OfflineNotice resources={isUefa ? [] : ['standings']} className="shrink-0 pt-3.5" />

                <div className="relative min-h-0 w-full flex-1 overflow-hidden">
                    {isUefa && uefaLoading ? (
                        <div className="flex h-64 items-center justify-center">
                            <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-yellow-400" />
                        </div>
                    ) : isUefa && uefaError ? (
                        <EmptyState text="Avrupa verileri şu anda yüklenemedi. Biraz sonra tekrar deneyebilirsin." />
                    ) : (!isUefa || uefaData) && (
                        <SwipePager
                            key={league}
                            pages={tabs.map(({ key }) => ({ id: key as string, content: renderTab(key) }))}
                            active={activeTab as string}
                            onChange={openTab}
                            onSettle={setArrivingTab}
                            prepare={false}
                            ownScroll
                        />
                    )}
                </div>
            </div>
        </ModalViewport>
    );
};

export default StandingsModal;
