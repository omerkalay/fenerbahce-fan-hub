import { useEffect, useRef, useState } from 'react';
import { useRankingPhotos } from '../../hooks/useRankingPhotos';
import { useShowMore, type ShowMore } from '../../hooks/useShowMore';
import { fetchLeagueLeaders } from '../../services/api';
import type { LeagueLeaders, PlayerStat, UefaCompetition } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { isFenerbahce } from '../../utils/uefaTies';
import SectionTabs from '../SectionTabs';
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
const LeagueRanking = ({ slug, seasonStartYear, metric, showMore }: { slug: string; seasonStartYear: number; metric: RankingMetric; showMore: ShowMore }) => {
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
    // As tall as the closed list, so that nothing below moves when it arrives.
    if (!leaders) return <p className="flex min-h-[14.2rem] items-center justify-center text-xs text-slate-400" role="status">Yükleniyor</p>;
    if (leaders[metric].length === 0) return <p className="text-xs text-slate-400">Bu sıralama henüz oluşmadı.</p>;

    const rows = leaders[metric].map(({ id, name, teamId, teamName, value, place }): PlayerRankingRow => ({
        key: id,
        name,
        value,
        place,
        note: localizeTeamName(teamName),
        ...(isFenerbahce(teamId) ? {} : { other: { teamId, teamName, photo: findPhoto(id) } })
    }));
    return <PlayerRankingList rows={rows} showMore={showMore} seasonStartYear={seasonStartYear} mixed />;
};

const PlayerRankingSection = ({ title, players, loading, error, metric, europe, emptyMessage, seasonStartYear }: PlayerRankingSectionProps) => {
    const [selectedTab, setSelectedTab] = useState(OWN_TAB);
    const showMore = useShowMore();
    const sectionRef = useRef<HTMLElement>(null);

    if (loading) {
        return <SkeletonCard lines={3} />;
    }

    const tabs = [
        { id: OWN_TAB, label: 'Fenerbahçe' },
        { id: LEAGUE_TAB, label: 'Süper Lig' },
        ...(europe ? [{ id: europe.mainSlug, label: europe.shortName }] : [])
    ];
    // Another season can have another European cup, or none.
    const activeTab = tabs.some((tab) => tab.id === selectedTab) ? selectedTab : OWN_TAB;
    const ownRows = players
        .filter((player) => player[metric] > 0)
        .sort((left, right) => right[metric] - left[metric])
        .map((player) => toOwnRow(player, metric));

    const renderList = (key: string) => {
        if (key !== OWN_TAB) return <LeagueRanking key={`${key}-${seasonStartYear}`} slug={key} seasonStartYear={seasonStartYear} metric={metric} showMore={showMore} />;
        if (error) return <p className="text-xs text-rose-300">{error}</p>;
        if (ownRows.length === 0) return <p className="text-xs text-slate-400">{emptyMessage}</p>;
        return <PlayerRankingList rows={ownRows} showMore={showMore} seasonStartYear={seasonStartYear} />;
    };

    return (
        <section ref={sectionRef} className="page-section">
            <h3 className="mb-3 text-base font-bold text-white">{title}</h3>
            <SectionTabs
                label={title}
                tabs={tabs}
                value={activeTab}
                onChange={setSelectedTab}
                renderTab={renderList}
                areaRef={sectionRef}
                passOn
                className="mb-1"
            />
        </section>
    );
};

export default PlayerRankingSection;
