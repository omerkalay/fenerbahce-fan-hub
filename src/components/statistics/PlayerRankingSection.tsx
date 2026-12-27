import { useEffect, useState } from 'react';
import { useRankingPhotos } from '../../hooks/useRankingPhotos';
import { fetchLeagueLeaders } from '../../services/api';
import type { LeagueLeaders, PlayerStat, UefaCompetition } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { isFenerbahce } from '../../utils/uefaTies';
import PlayerRankingList, { type PlayerRankingRow } from './PlayerRankingList';
import SkeletonCard from './SkeletonCard';

type RankingMetric = 'goals' | 'assists';

const OWN_TAB = 'own';
const LEAGUE_TAB = 'tur.1';

interface PlayerRankingSectionProps {
    title: string;
    players: PlayerStat[];
    loading: boolean;
    error: string | null;
    metric: RankingMetric;
    /** The European cup of the season, which gets its own list. */
    europe: UefaCompetition | null;
    emptyMessage: string;
    seasonStartYear: number;
}

const toOwnRow = (player: PlayerStat, metric: RankingMetric): PlayerRankingRow => {
    const [league, europe] = metric === 'goals' ? [player.leagueGoals, player.europaGoals] : [player.leagueAssists, player.europaAssists];
    return {
        key: player.playerId,
        name: player.name,
        value: player[metric],
        note: [league > 0 && `${league} Süper Lig`, europe > 0 && `${europe} Avrupa`].filter(Boolean).join(', ')
    };
};

/** Scorers or assisters of a whole competition. */
const LeagueRanking = ({ slug, seasonStartYear, metric }: { slug: string; seasonStartYear: number; metric: RankingMetric }) => {
    const [leaders, setLeaders] = useState<LeagueLeaders | null>(null);
    const [failed, setFailed] = useState(false);
    const findPhoto = useRankingPhotos();

    useEffect(() => {
        let active = true;
        fetchLeagueLeaders(slug, seasonStartYear).then(
            (loaded) => active && setLeaders(loaded),
            () => active && setFailed(true)
        );
        return () => {
            active = false;
        };
    }, [slug, seasonStartYear]);

    if (failed) return <p className="text-xs text-rose-300">Sıralama şu anda yüklenemedi.</p>;
    if (!leaders) return <p className="py-6 text-center text-xs text-slate-400" role="status">Yükleniyor</p>;
    if (leaders[metric].length === 0) return <p className="text-xs text-slate-400">Bu sıralama henüz oluşmadı.</p>;

    const rows = leaders[metric].map(({ id, name, teamId, teamName, value, place }): PlayerRankingRow => ({
        key: id,
        name,
        value,
        place,
        note: localizeTeamName(teamName),
        ...(isFenerbahce(teamId) ? {} : { other: { teamId, teamName, photo: findPhoto(id) } })
    }));
    return <PlayerRankingList rows={rows} seasonStartYear={seasonStartYear} mixed />;
};

const PlayerRankingSection = ({ title, players, loading, error, metric, europe, emptyMessage, seasonStartYear }: PlayerRankingSectionProps) => {
    const [selectedTab, setSelectedTab] = useState(OWN_TAB);

    if (loading) {
        return <SkeletonCard lines={3} />;
    }

    const tabs = [
        { key: OWN_TAB, label: 'Fenerbahçe' },
        { key: LEAGUE_TAB, label: 'Süper Lig' },
        ...(europe ? [{ key: europe.mainSlug, label: europe.shortName }] : [])
    ];
    // Another season can have another European cup, or none.
    const activeTab = tabs.some((tab) => tab.key === selectedTab) ? selectedTab : OWN_TAB;
    const ownRows = players
        .filter((player) => player[metric] > 0)
        .sort((left, right) => right[metric] - left[metric])
        .map((player) => toOwnRow(player, metric));

    return (
        <section className="page-section">
            <h3 className="mb-3 text-base font-bold text-white">{title}</h3>
            <div className="mb-1 flex gap-5 border-b border-white/5">
                {tabs.map(({ key, label }) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={activeTab === key}
                        onClick={() => setSelectedTab(key)}
                        className={`tap-area relative whitespace-nowrap pb-2 text-xs font-medium tracking-wide transition-all duration-200 ${activeTab === key
                            ? 'text-yellow-300'
                            : 'text-slate-500 hover:text-slate-400'}`}
                    >
                        {label}
                        {activeTab === key && (
                            <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-yellow-400" />
                        )}
                    </button>
                ))}
            </div>
            {activeTab !== OWN_TAB ? (
                <LeagueRanking key={`${activeTab}-${seasonStartYear}`} slug={activeTab} seasonStartYear={seasonStartYear} metric={metric} />
            ) : error ? (
                <p className="text-xs text-rose-300">{error}</p>
            ) : ownRows.length === 0 ? (
                <p className="text-xs text-slate-400">{emptyMessage}</p>
            ) : (
                <PlayerRankingList rows={ownRows} seasonStartYear={seasonStartYear} />
            )}
        </section>
    );
};

export default PlayerRankingSection;
