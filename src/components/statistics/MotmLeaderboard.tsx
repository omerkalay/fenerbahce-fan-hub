import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { useShowMore } from '../../hooks/useShowMore';
import PlayerRankingList from './PlayerRankingList';
import SkeletonCard from './SkeletonCard';
import { database } from '../../firebase';

interface MotmAward {
    name: string;
    count: number;
}

interface MotmLeaderboardProps {
    seasonStartYear: number;
}

/** Keyed by season where it is used, so coming back to the page keeps the list. */
const MotmLeaderboard = ({ seasonStartYear }: MotmLeaderboardProps) => {
    const [awards, setAwards] = useState<MotmAward[] | null>(null);
    const showMore = useShowMore();
    const [error, setError] = useState(false);

    useEffect(() => {
        return onValue(
            ref(database, `motm/awards/${seasonStartYear}`),
            (snapshot) => {
                setError(false);
                const value = (snapshot.val() || {}) as Record<string, Partial<MotmAward>>;
                setAwards(
                    Object.values(value)
                        .map((entry) => ({ name: String(entry?.name || ''), count: Number(entry?.count) || 0 }))
                        .filter((entry) => entry.name && entry.count > 0)
                        .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name, 'tr'))
                );
            },
            () => setError(true)
        );
    }, [seasonStartYear]);

    if (awards === null && !error) {
        return <SkeletonCard lines={3} />;
    }

    const rows = (awards || []).map((award) => ({ key: award.name, name: award.name, value: award.count }));

    return (
        <section className="page-section">
            <h3 className="text-base font-bold text-white">Maçın Oyuncusu</h3>
            <p className="mb-3 mt-0.5 text-xs text-slate-400">Taraftar oylarıyla seçilmiştir.</p>
            {error ? (
                <p className="text-xs text-rose-300">Maçın oyuncusu verileri yüklenemedi.</p>
            ) : rows.length === 0 ? (
                <p className="text-xs text-slate-400">Bu sezon henüz maçın oyuncusu seçilmedi.</p>
            ) : (
                <PlayerRankingList rows={rows} showMore={showMore} seasonStartYear={seasonStartYear} />
            )}
        </section>
    );
};

export default MotmLeaderboard;
