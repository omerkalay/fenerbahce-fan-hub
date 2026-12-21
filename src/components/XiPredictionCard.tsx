import { useEffect, useState } from 'react';
import { get, onValue, ref } from 'firebase/database';
import { ChevronRight, ClipboardList } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { PREDICTION_RESULT_VISIBLE_MS, isPredictableMatch } from '../utils/predictions';
import { XI_LOCK_BEFORE_KICKOFF_MS, XI_SIZE } from '../utils/xiPredictions';
import { localizeTeamName } from '../utils/localize';
import type { MatchData, XiPredictionEntry, XiPredictionMeta, XiPredictionResult } from '../types';

interface XiPredictionCardProps {
    matchData: MatchData | null;
    onOpenBuilder?: () => void;
}

const FENERBAHCE_ID = 3052;

/**
 * The home screen's İlk 11 tahmini card: a shortcut to the builder before the
 * lock, the fan's status until kickoff, and their result for a day after it.
 */
const XiPredictionCard = ({ matchData, onOpenBuilder }: XiPredictionCardProps) => {
    const { user } = useAuth();
    const [now, setNow] = useState(() => Date.now());
    const [entry, setEntry] = useState<XiPredictionEntry | null>(null);
    const [count, setCount] = useState(0);
    const [latestId, setLatestId] = useState<string | null>(null);
    const [latest, setLatest] = useState<{ meta: XiPredictionMeta; result: XiPredictionResult; entry: XiPredictionEntry } | null>(null);

    const matchId = matchData?.id != null ? String(matchData.id) : null;
    const predictable = isPredictableMatch(matchData);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => onValue(ref(database, 'predictions/xi/latest'), (snapshot) => {
        setLatestId(snapshot.exists() ? String(snapshot.val()) : null);
    }, () => setLatestId(null)), []);

    useEffect(() => {
        if (!latestId || !user) {
            setLatest(null);
            return;
        }
        let active = true;
        Promise.all([
            get(ref(database, `predictions/xi/matches/${latestId}/meta`)),
            get(ref(database, `predictions/xi/matches/${latestId}/result`)),
            get(ref(database, `predictions/xi/matches/${latestId}/entries/${user.uid}`))
        ])
            .then(([metaSnapshot, resultSnapshot, entrySnapshot]) => {
                if (!active) return;
                const meta = metaSnapshot.val() as XiPredictionMeta | null;
                const result = resultSnapshot.val() as XiPredictionResult | null;
                const own = entrySnapshot.val() as XiPredictionEntry | null;
                setLatest(meta && result && own && own.correct != null ? { meta, result, entry: own } : null);
            })
            .catch((loadError) => console.error('Latest XI prediction lookup failed:', loadError));
        return () => {
            active = false;
        };
    }, [latestId, user]);

    useEffect(() => {
        if (!matchId || !predictable || !user) {
            setEntry(null);
            return;
        }
        let active = true;
        get(ref(database, `predictions/xi/matches/${matchId}/entries/${user.uid}`))
            .then((snapshot) => {
                if (active) setEntry(snapshot.val() as XiPredictionEntry | null);
            })
            .catch((loadError) => console.error('Own XI prediction lookup failed:', loadError));
        return () => {
            active = false;
        };
    }, [matchId, predictable, user]);

    useEffect(() => {
        if (!matchId || !predictable) return;
        return onValue(ref(database, `predictions/xi/matches/${matchId}/count`), (snapshot) => {
            setCount(Number(snapshot.val()) || 0);
        }, () => setCount(0));
    }, [matchId, predictable]);

    const showLatest = Boolean(latest && now < Number(latest.meta.kickoffAt) + PREDICTION_RESULT_VISIBLE_MS && latestId !== matchId);
    const kickoffMs = matchData ? matchData.startTimestamp * 1000 : 0;
    const locked = now >= kickoffMs - XI_LOCK_BEFORE_KICKOFF_MS;
    const showCurrent = Boolean(matchData && predictable && matchId !== latestId && (!locked || entry));
    if (!showLatest && !showCurrent) return null;

    const opponent = matchData
        ? localizeTeamName((matchData.homeTeam.id === FENERBAHCE_ID ? matchData.awayTeam : matchData.homeTeam).name)
        : 'Rakip';

    return (
        <div className="space-y-3">
            {showLatest && latest && (
                <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-md" aria-label="İlk 11 tahmini sonucu">
                    <div className="flex items-center gap-3 p-4">
                        <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                            <ClipboardList className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <h3 className="text-base font-bold text-white">İlk 11 Tahmini</h3>
                            <p className="truncate text-xs text-slate-400">
                                Fenerbahçe - {localizeTeamName(latest.meta.opponentName)} · {latest.entry.correct}/{XI_SIZE} doğru
                            </p>
                        </div>
                        <span className={`rounded-xl px-3 py-2 text-lg font-black ${(latest.entry.points ?? 0) > 0 ? 'bg-green-500/15 text-green-300' : 'bg-white/5 text-slate-400'}`}>
                            +{latest.entry.points ?? 0} puan
                        </span>
                    </div>
                    <p className="border-t border-white/5 px-4 py-3 text-[11px] text-slate-500">
                        {latest.result.predictions} tahmin · ortalama {String(latest.result.averageCorrect).replace('.', ',')} doğru · {latest.result.perfect} kişi 11'de 11
                    </p>
                </section>
            )}
            {showCurrent && (
                <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-md" aria-label="İlk 11 tahmini">
                    <button
                        type="button"
                        onClick={onOpenBuilder}
                        disabled={locked || !onOpenBuilder}
                        className="flex w-full items-center gap-3 p-4 text-left transition-colors enabled:hover:bg-white/[0.03]"
                    >
                        <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                            <ClipboardList className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <h3 className="text-base font-bold text-white">İlk 11 Tahmini</h3>
                            <p className="truncate text-xs text-slate-400">
                                {locked
                                    ? 'Tahminin kilitlendi · Maç sonunda puanlanacak'
                                    : entry
                                        ? 'Tahminin kayıtlı · Kadro Kur\'dan değiştirebilirsin'
                                        : 'Kadro Kur\'da 11\'ini diz ve kaydet'}
                            </p>
                            {count > 0 && <p className="text-[11px] text-slate-500">{count} kişi tahmin etti</p>}
                        </div>
                        {!locked && onOpenBuilder && <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" />}
                    </button>
                    <p className="sr-only">Fenerbahçe - {opponent}</p>
                </section>
            )}
        </div>
    );
};

export default XiPredictionCard;
