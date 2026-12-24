import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { ChevronDown } from 'lucide-react';
import PlayerButton from '../player/PlayerButton';
import SkeletonCard from './SkeletonCard';
import { database } from '../../firebase';
import { localizePlayerName } from '../../utils/playerDisplay';

interface MotmAward {
    name: string;
    count: number;
}

interface MotmLeaderboardProps {
    seasonStartYear: number;
}

const MotmLeaderboard = ({ seasonStartYear }: MotmLeaderboardProps) => {
    const [awards, setAwards] = useState<MotmAward[] | null>(null);
    const [error, setError] = useState(false);
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
        setAwards(null);
        setError(false);
        setExpanded(false);
        return onValue(
            ref(database, `motm/awards/${seasonStartYear}`),
            (snapshot) => {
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
        return <SkeletonCard lines={5} />;
    }

    const rows = (awards || []).slice(0, expanded ? 10 : 5);

    return (
        <section className="glass-panel rounded-2xl p-4">
            <h3 className="text-sm font-bold text-white">Maçın Oyuncusu</h3>
            <p className="mb-3 mt-0.5 text-[11px] text-slate-500">Taraftar oylarıyla seçilmiştir.</p>
            {error ? (
                <p className="text-xs text-rose-300">Maçın oyuncusu verileri yüklenemedi.</p>
            ) : rows.length === 0 ? (
                <p className="text-xs text-slate-400">Bu sezon henüz maçın oyuncusu seçilmedi.</p>
            ) : (
                <>
                    <div className="space-y-1">
                        {rows.map((award, index) => (
                            <PlayerButton key={award.name} name={award.name} seasonStartYear={seasonStartYear} className="flex w-full items-center gap-3 py-1.5 border-b border-white/5 last:border-0">
                                <span className="text-xs text-slate-500 w-5 text-right font-medium">{index + 1}</span>
                                <span className="text-sm text-white truncate flex-1 max-w-[200px]">{localizePlayerName(award.name)}</span>
                                <span className="text-sm font-bold text-yellow-400">{award.count}</span>
                            </PlayerButton>
                        ))}
                    </div>

                    {(awards || []).length > 5 && (
                        <button
                            onClick={() => setExpanded((value) => !value)}
                            className="w-full flex items-center justify-center gap-1.5 mt-2 pt-2 border-t border-white/5 text-[11px] text-slate-400 hover:text-slate-300 transition-colors"
                        >
                            <span>{expanded ? 'Daha Az' : 'Daha Fazla'}</span>
                            <ChevronDown size={13} className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                        </button>
                    )}
                </>
            )}
        </section>
    );
};

export default MotmLeaderboard;
