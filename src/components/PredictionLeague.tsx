import { useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { Trophy } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import SeasonSelector from './SeasonSelector';
import SkeletonCard from './statistics/SkeletonCard';
import { getCurrentSeasonStartYear, getRecentSeasonOptions } from '../utils/seasons';
import { rankLeaderboard, type RankedEntry } from '../utils/predictions';
import type { PredictionLeaderboardEntry } from '../types';

const TOP_COUNT = 20;

const Row = ({ entry, highlight }: { entry: RankedEntry; highlight: boolean }) => (
    <li className={`flex items-center gap-3 border-b border-white/5 px-1 py-2 last:border-0 ${highlight ? 'rounded-lg bg-yellow-400/10' : ''}`}>
        <span className={`w-6 text-right text-xs font-black ${entry.rank <= 3 ? 'text-yellow-400' : 'text-slate-500'}`}>{entry.rank}</span>
        <span className="min-w-0 flex-1 truncate text-sm text-white">
            {entry.name}
            {highlight && <span className="ml-1.5 text-[10px] font-bold text-yellow-300">Sen</span>}
        </span>
        <span className="w-14 text-right text-[11px] text-slate-500">{entry.exact} tam</span>
        <span className="w-12 text-right text-sm font-black text-yellow-400">{entry.points}</span>
    </li>
);

const PredictionLeague = () => {
    const { user } = useAuth();
    const [seasonStartYear, setSeasonStartYear] = useState(() => getCurrentSeasonStartYear());
    const seasonOptions = useMemo(() => getRecentSeasonOptions(), []);
    const [entries, setEntries] = useState<RankedEntry[] | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        setEntries(null);
        setError(false);
        return onValue(
            ref(database, `predictions/leaderboard/${seasonStartYear}`),
            (snapshot) => setEntries(rankLeaderboard(snapshot.val() as Record<string, Partial<PredictionLeaderboardEntry>> | null)),
            () => setError(true)
        );
    }, [seasonStartYear]);

    const top = (entries || []).slice(0, TOP_COUNT);
    const own = user ? (entries || []).find((entry) => entry.uid === user.uid) : undefined;
    const ownOutsideTop = own && !top.some((entry) => entry.uid === own.uid);

    return (
        <div className="min-h-screen space-y-4 pb-24">
            <div className="flex items-center justify-between gap-3 px-1 pb-0.5">
                <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">Tahmin Ligi</p>
                    <p className="text-[11px] text-slate-500">Tam skor 3 puan, doğru sonuç 1 puan.</p>
                </div>
                <SeasonSelector
                    value={seasonStartYear}
                    options={seasonOptions}
                    onChange={setSeasonStartYear}
                    minimal
                    className="shrink-0"
                />
            </div>

            {entries === null && !error ? (
                <SkeletonCard lines={8} />
            ) : (
                <section className="glass-panel rounded-2xl p-4" aria-label="Tahmin Ligi sıralaması">
                    <div className="mb-3 flex items-center gap-3">
                        <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                            <Trophy className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base font-bold text-white">Sıralama</h3>
                            <p className="text-xs text-slate-400">
                                {own ? `Sıran: ${own.rank}. · ${own.points} puan` : user ? 'Henüz puanlanan tahminin yok' : 'Sıranı görmek için giriş yap'}
                            </p>
                        </div>
                    </div>
                    {error ? (
                        <p className="text-xs text-rose-300">Tahmin Ligi yüklenemedi.</p>
                    ) : top.length === 0 ? (
                        <p className="text-xs text-slate-400">Bu sezon henüz puanlanan tahmin yok. Ana ekrandaki Skor Tahmini kartından ilk tahmini sen yap.</p>
                    ) : (
                        <ol>
                            {top.map((entry) => <Row key={entry.uid} entry={entry} highlight={entry.uid === user?.uid} />)}
                            {ownOutsideTop && own && (
                                <>
                                    <li className="py-1 text-center text-xs text-slate-600" aria-hidden="true">⋯</li>
                                    <Row entry={own} highlight />
                                </>
                            )}
                        </ol>
                    )}
                </section>
            )}
        </div>
    );
};

export default PredictionLeague;
