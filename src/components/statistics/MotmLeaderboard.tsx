import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { Award } from 'lucide-react';
import { database } from '../../firebase';
import { localizePlayerName } from '../../utils/playerDisplay';

interface MotmAward {
    name: string;
    count: number;
}

interface MotmLeaderboardProps {
    seasonStartYear: number;
}

const MAX_ROWS = 5;

const MotmLeaderboard = ({ seasonStartYear }: MotmLeaderboardProps) => {
    const [awards, setAwards] = useState<MotmAward[] | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        setAwards(null);
        setError(false);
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

    return (
        <section className="glass-panel rounded-2xl p-4" aria-label="Sezonun maçın adamları">
            <div className="mb-3 flex items-center gap-2">
                <Award className="h-4 w-4 text-yellow-400" aria-hidden="true" />
                <h3 className="text-[15px] font-bold text-white">Sezonun Maçın Adamları</h3>
            </div>
            {error ? (
                <p className="text-xs text-rose-300">Maçın adamı verileri yüklenemedi.</p>
            ) : awards === null ? (
                <p className="text-xs text-slate-500">Yükleniyor...</p>
            ) : awards.length === 0 ? (
                <p className="text-xs text-slate-400">Bu sezon henüz maçın adamı seçilmedi.</p>
            ) : (
                <ol className="space-y-0">
                    {awards.slice(0, MAX_ROWS).map((award, index) => (
                        <li key={award.name} className="flex items-center gap-3 border-b border-white/5 py-2.5 last:border-0">
                            <span className={`w-5 text-center text-xs font-black ${index === 0 ? 'text-yellow-400' : 'text-slate-500'}`}>{index + 1}</span>
                            <span className="min-w-0 flex-1 truncate text-sm text-white">{localizePlayerName(award.name)}</span>
                            <span className="text-sm font-bold text-white">{award.count}</span>
                            <span className="text-[11px] text-slate-500">kez</span>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
};

export default MotmLeaderboard;
