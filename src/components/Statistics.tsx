import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchPlayerStats, fetchUefaJourney, subscribePlayerStatus } from '../services/api';
import type { PlayerStat, PlayerStatusEntry, SeasonState, UefaCompetition } from '../types';
import PlayerRankingSection from './statistics/PlayerRankingSection';
import EuropeanTripMap from './statistics/EuropeanTripMap';
import SkeletonCard from './statistics/SkeletonCard';
import PlayerStatusSection from './statistics/PlayerStatusSection';
import SeasonSelector from './SeasonSelector';
import SwipePager from './SwipePager';
import { getCurrentSeasonStartYear, getRecentSeasonOptions } from '../utils/seasons';
import { useLinkParam } from '../utils/appLinks';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { readCachedStatistics } from '../services/api/data-source';
import PlayerSearch from './player/PlayerSearch';
import KeeperRanking from './statistics/KeeperRanking';
import DroppedPoints from './statistics/DroppedPoints';
import EuropeanGoalMap from './statistics/EuropeanGoalMap';
import FormerPlayerList from './statistics/FormerPlayerList';
import LeaguePlaces from './statistics/LeaguePlaces';
import MotmLeaderboard from './statistics/MotmLeaderboard';
import SquadAppearances from './statistics/SquadAppearances';
import RecentForm from './statistics/RecentForm';
import PenaltyTable from './statistics/PenaltyTable';
import PointsRace from './statistics/PointsRace';
import Contracts from './statistics/Contracts';
import SameFixtures from './statistics/SameFixtures';
import SquadValue from './statistics/SquadValue';
import CoachRecords from './statistics/CoachRecords';
import Opponents from './statistics/Opponents';
import StreakList from './statistics/StreakList';
import Transfers from './Transfers';

type StatisticsTab = 'players' | 'team' | 'league' | 'squad';

const TABS: Array<{ id: StatisticsTab; label: string }> = [
    { id: 'players', label: 'Oyuncular' },
    { id: 'team', label: 'Takım' },
    { id: 'league', label: 'Lig' },
    { id: 'squad', label: 'Kadro' },
];

const Statistics: React.FC<{ seasonState?: SeasonState }> = ({ seasonState = 'unknown' }) => {
    const [tab, setTab] = useState<StatisticsTab>('players');
    // While a swiped tab is still arriving, the bar already shows where it goes.
    const [arrivingTab, setArrivingTab] = useState<StatisticsTab | null>(null);
    const pageRef = useRef<HTMLDivElement>(null);
    const barRef = useRef<HTMLDivElement>(null);
    const openTab = (id: StatisticsTab) => {
        setArrivingTab(null);
        setTab(id);
    };

    const [linkedTab, clearLinkedTab] = useLinkParam('bolum');
    useEffect(() => {
        if (!linkedTab) return;
        clearLinkedTab();
        if (linkedTab === 'kadro') openTab('squad');
    }, [clearLinkedTab, linkedTab]);

    const { modes } = useDataSource();
    const [selectedSeasonStartYear, setSelectedSeasonStartYear] = useState<number>(() => getCurrentSeasonStartYear());
    const seasonOptions = useMemo(() => getRecentSeasonOptions(), []);

    const [scorers, setScorers] = useState<PlayerStat[]>([]);
    const [scorersLoading, setScorersLoading] = useState(true);
    const [scorersError, setScorersError] = useState<string | null>(null);

    const [assisters, setAssisters] = useState<PlayerStat[]>([]);
    const [assistersLoading, setAssistersLoading] = useState(true);
    const [assistersError, setAssistersError] = useState<string | null>(null);

    const [playerStatus, setPlayerStatus] = useState<PlayerStatusEntry[]>([]);
    const [statusLoading, setStatusLoading] = useState(true);
    const [statusError, setStatusError] = useState<string | null>(null);

    // The European cup Fenerbahçe played in that season, once past its qualifiers.
    const [europeOf, setEuropeOf] = useState<{ season: number; competition: UefaCompetition } | null>(null);
    const europe = europeOf?.season === selectedSeasonStartYear ? europeOf.competition : null;

    useEffect(() => {
        let cancelled = false;
        void fetchUefaJourney(selectedSeasonStartYear).then((journey) => {
            if (cancelled || !journey) return;
            const { state, competition } = journey.participation;
            if (competition && ['league_phase', 'knockout', 'eliminated'].includes(state)) setEuropeOf({ season: selectedSeasonStartYear, competition });
        });
        return () => {
            cancelled = true;
        };
    }, [selectedSeasonStartYear]);

    // Rankings already on screen stay there while the tab, coming back into view, refreshes them.
    const shownRankingRef = useRef<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const rankingKey = `${modes.statistics}-${selectedSeasonStartYear}`;
        const load = async () => {
            setScorersError(null);
            setAssistersError(null);
            if (shownRankingRef.current !== rankingKey) {
                setScorersLoading(true);
                setAssistersLoading(true);
                setScorers([]);
                setAssisters([]);
            }

            try {
                const stats = modes.statistics === 'cache'
                    ? (await readCachedStatistics(selectedSeasonStartYear))?.players ?? null
                    : await fetchPlayerStats(selectedSeasonStartYear);
                if (cancelled) return;
                if (!stats) throw new Error('Cached statistics are unavailable.');
                setScorers(stats);
                setAssisters(stats);
                shownRankingRef.current = rankingKey;
            } catch {
                // Rankings already on screen beat an error in their place.
                if (!cancelled && shownRankingRef.current !== rankingKey) {
                    setScorersError('Gol krallığı verileri yüklenemedi.');
                    setAssistersError('Asist krallığı verileri yüklenemedi.');
                }
            } finally {
                if (!cancelled) {
                    setScorersLoading(false);
                    setAssistersLoading(false);
                }
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [modes.statistics, selectedSeasonStartYear]);

    useEffect(() => {
        const unsubscribe = subscribePlayerStatus(
            (entries) => {
                setPlayerStatus(entries);
                setStatusError(null);
                setStatusLoading(false);
            },
            () => {
                setStatusError('Sakatlık verileri yüklenemedi.');
                setStatusLoading(false);
            }
        );
        return unsubscribe;
    }, []);

    const tabContent: Record<StatisticsTab, React.ReactNode> = {
        // Everything here follows the chosen season; the other tabs always show this one.
        players: (
            <>
                <div className="flex items-center gap-2 pb-5 pt-4">
                    <PlayerSearch statuses={playerStatus} />
                    <SeasonSelector
                        value={selectedSeasonStartYear}
                        options={seasonOptions}
                        onChange={setSelectedSeasonStartYear}
                        className="shrink-0"
                    />
                </div>
                <PlayerRankingSection
                    title="Gol Krallığı"
                    players={scorers}
                    loading={scorersLoading}
                    error={scorersError}
                    metric="goals"
                    europe={europe}
                    emptyMessage="Gol istatistiği henüz mevcut değil."
                    seasonStartYear={selectedSeasonStartYear}
                />
                <PlayerRankingSection
                    title="Asist Krallığı"
                    players={assisters}
                    loading={assistersLoading}
                    error={assistersError}
                    metric="assists"
                    europe={europe}
                    emptyMessage="Asist istatistiği henüz mevcut değil."
                    seasonStartYear={selectedSeasonStartYear}
                />
                <MotmLeaderboard key={`motm-${selectedSeasonStartYear}`} seasonStartYear={selectedSeasonStartYear} />
                <SquadAppearances key={`appearances-${selectedSeasonStartYear}`} seasonStartYear={selectedSeasonStartYear} />
            </>
        ),
        team: (
            <>
                <RecentForm />
                <PointsRace />
                <SameFixtures />
                <CoachRecords />
                <Opponents />
                <StreakList />
                <EuropeanGoalMap />
                <EuropeanTripMap />
            </>
        ),
        league: (
            <>
                <LeaguePlaces />
                <DroppedPoints />
                <PenaltyTable />
                <KeeperRanking />
            </>
        ),
        squad: (
            <>
                {statusLoading ? (
                    <SkeletonCard lines={3} />
                ) : statusError ? (
                    <section className="page-section">
                        <h3 className="text-base font-bold text-white mb-3">Sakatlık ve Ceza Durumu</h3>
                        <p className="text-xs text-rose-300">{statusError}</p>
                    </section>
                ) : <PlayerStatusSection entries={playerStatus} />}
                <Transfers seasonState={seasonState} place="season" />
                <Contracts />
                <SquadValue />
                <FormerPlayerList />
            </>
        ),
    };

    return (
        <div ref={pageRef} className="min-h-screen pb-6">
            <div ref={barRef} className="fixture-toolbar sticky top-0 z-30">
                <div className="page-tabs" role="tablist" aria-label="İstatistik türü">
                    {TABS.map(({ id, label }) => (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={(arrivingTab ?? tab) === id}
                            onClick={() => openTab(id)}
                            className="page-tab"
                        >
                            <span>{label}</span>
                        </button>
                    ))}
                </div>
            </div>
            <SwipePager
                pages={TABS.map(({ id }) => ({ id, content: tabContent[id] }))}
                active={tab}
                onChange={openTab}
                onSettle={setArrivingTab}
                areaRef={pageRef}
                headRef={barRef}
                gap={32}
                pageClassName="statistics-tab"
            />
        </div>
    );
};

export default Statistics;
