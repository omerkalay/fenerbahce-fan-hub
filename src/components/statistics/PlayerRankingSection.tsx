import { useState } from 'react';
import type { PlayerStat } from '../../types';
import PlayerRankingList from './PlayerRankingList';
import SkeletonCard from './SkeletonCard';

type CompetitionTab = 'total' | 'league' | 'europa';
type RankingMetric = 'goals' | 'assists';

interface PlayerRankingSectionProps {
    title: string;
    players: PlayerStat[];
    loading: boolean;
    error: string | null;
    metric: RankingMetric;
    emptyMessage: string;
    emptyTabMessage: string;
    seasonStartYear?: number;
}

const getPlayerValue = (player: PlayerStat, metric: RankingMetric, tab: CompetitionTab): number => {
    if (metric === 'goals') {
        if (tab === 'league') return player.leagueGoals;
        if (tab === 'europa') return player.europaGoals;
        return player.goals;
    }

    if (tab === 'league') return player.leagueAssists;
    if (tab === 'europa') return player.europaAssists;
    return player.assists;
};

const TAB_OPTIONS: Array<{ key: CompetitionTab; label: string }> = [
    { key: 'total', label: 'Toplam' },
    { key: 'league', label: 'Süper Lig' },
    { key: 'europa', label: 'Avrupa' },
];

const PlayerRankingSection: React.FC<PlayerRankingSectionProps> = ({
    title,
    players,
    loading,
    error,
    metric,
    emptyMessage,
    emptyTabMessage,
    seasonStartYear,
}) => {
    const [activeTab, setActiveTab] = useState<CompetitionTab>('total');

    const hasTotalData = players.some((player) => getPlayerValue(player, metric, 'total') > 0);
    const sorted = [...players]
        .sort((a, b) => getPlayerValue(b, metric, activeTab) - getPlayerValue(a, metric, activeTab))
        .filter((player) => getPlayerValue(player, metric, activeTab) > 0);

    if (loading) {
        return <SkeletonCard lines={3} />;
    }

    return (
        <section className="page-section">
            <h3 className="mb-3 text-base font-bold text-white">{title}</h3>
            {error ? (
                <p className="text-xs text-rose-300">{error}</p>
            ) : !hasTotalData ? (
                <p className="text-xs text-slate-400">{emptyMessage}</p>
            ) : (
                <>
                    <div className="flex gap-5 mb-3 border-b border-white/5">
                        {TAB_OPTIONS.map(({ key, label }) => (
                            <button
                                key={key}
                                onClick={() => setActiveTab(key)}
                                className={`tap-area relative text-xs font-medium pb-2 transition-all duration-200 tracking-wide ${activeTab === key
                                    ? 'text-yellow-300'
                                    : 'text-slate-500 hover:text-slate-400'}`}
                            >
                                {label}
                                {activeTab === key && (
                                    <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-yellow-400 rounded-full" />
                                )}
                            </button>
                        ))}
                    </div>

                    {sorted.length === 0 ? (
                        <p className="text-xs text-slate-400">{emptyTabMessage}</p>
                    ) : (
                        <PlayerRankingList
                            key={activeTab}
                            rows={sorted.map((player) => ({ key: player.playerId, name: player.name, value: getPlayerValue(player, metric, activeTab) }))}
                            seasonStartYear={seasonStartYear}
                        />
                    )}
                </>
            )}
        </section>
    );
};

export default PlayerRankingSection;
