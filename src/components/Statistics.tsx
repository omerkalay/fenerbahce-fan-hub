import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchFormResults, fetchPlayerStats, fetchUefaJourney, subscribePlayerStatus } from '../services/api';
import type { FormResult, PlayerStat, PlayerStatusEntry, UefaCompetition } from '../types';
import FormChart from './statistics/FormChart';
import PlayerRankingSection from './statistics/PlayerRankingSection';
import SkeletonCard from './statistics/SkeletonCard';
import PlayerStatusSection from './statistics/PlayerStatusSection';
import SeasonSelector from './SeasonSelector';
import { getCurrentSeasonStartYear, getRecentSeasonOptions } from '../utils/seasons';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { readCachedStatistics } from '../services/api/data-source';
import PlayerSearch from './player/PlayerSearch';
import KeeperRanking from './statistics/KeeperRanking';
import EuropeanGoalMap from './statistics/EuropeanGoalMap';
import FormerPlayerList from './statistics/FormerPlayerList';
import MotmLeaderboard from './statistics/MotmLeaderboard';
import SquadAppearances from './statistics/SquadAppearances';
import PointsRace from './statistics/PointsRace';
import SquadValue from './statistics/SquadValue';
import StreakList from './statistics/StreakList';

const Statistics: React.FC = () => {
    const { modes } = useDataSource();
    const [selectedSeasonStartYear, setSelectedSeasonStartYear] = useState<number>(() => getCurrentSeasonStartYear());
    const seasonOptions = useMemo(() => getRecentSeasonOptions(), []);

    const [scorers, setScorers] = useState<PlayerStat[]>([]);
    const [scorersLoading, setScorersLoading] = useState(true);
    const [scorersError, setScorersError] = useState<string | null>(null);

    const [assisters, setAssisters] = useState<PlayerStat[]>([]);
    const [assistersLoading, setAssistersLoading] = useState(true);
    const [assistersError, setAssistersError] = useState<string | null>(null);

    const [form, setForm] = useState<FormResult[]>([]);
    const [formLoading, setFormLoading] = useState(true);
    const [formError, setFormError] = useState<string | null>(null);

    const [playerStatus, setPlayerStatus] = useState<PlayerStatusEntry[]>([]);
    const [statusLoading, setStatusLoading] = useState(true);
    const [statusError, setStatusError] = useState<string | null>(null);

    // The European cup Fenerbahçe played in that season, once past its qualifiers.
    const [europe, setEurope] = useState<UefaCompetition | null>(null);

    useEffect(() => {
        let cancelled = false;
        setEurope(null);
        void fetchUefaJourney(selectedSeasonStartYear).then((journey) => {
            if (cancelled || !journey) return;
            const { state, competition } = journey.participation;
            if (['league_phase', 'knockout', 'eliminated'].includes(state)) setEurope(competition);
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
                if (!cancelled) {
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
        let cancelled = false;
        const load = async () => {
            try {
                const results = modes.statistics === 'cache'
                    ? (await readCachedStatistics(selectedSeasonStartYear))?.form ?? null
                    : await fetchFormResults();
                if (cancelled) return;
                if (!results) throw new Error('Cached form is unavailable.');
                setFormError(null);
                setForm(results);
            } catch {
                if (!cancelled) setFormError('Form verileri yüklenemedi.');
            } finally {
                if (!cancelled) setFormLoading(false);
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

    return (
        <div className="min-h-screen pb-24">
            <PlayerSearch statuses={playerStatus} />

            <div className="flex items-center justify-between gap-3 pb-3">
                <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">Gol ve Asist Krallığı sezonu</p>
                    <p className="text-xs text-slate-500">İki sıralama da birlikte güncellenir.</p>
                </div>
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

            <KeeperRanking />

            <MotmLeaderboard seasonStartYear={selectedSeasonStartYear} />

            <SquadAppearances seasonStartYear={selectedSeasonStartYear} />

            <SquadValue />

            <EuropeanGoalMap />

            <PointsRace />

            <StreakList />

            <FormerPlayerList />

            {formLoading ? (
                <SkeletonCard lines={2} />
            ) : (
                <section className="page-section">
                    <h3 className="text-base font-bold text-white mb-3">Son Form</h3>
                    {formError ? (
                        <p className="text-xs text-rose-300">{formError}</p>
                    ) : form.length === 0 ? (
                        <p className="text-xs text-slate-400">Form verisi henüz mevcut değil.</p>
                    ) : (
                        <FormChart matches={form} />
                    )}
                </section>
            )}

            {statusLoading ? (
                <SkeletonCard lines={3} />
            ) : statusError ? (
                <section className="page-section">
                    <h3 className="text-base font-bold text-white mb-3">Sakatlık ve Ceza Durumu</h3>
                    <p className="text-xs text-rose-300">{statusError}</p>
                </section>
            ) : <PlayerStatusSection entries={playerStatus} />}
        </div>
    );
};

export default Statistics;
