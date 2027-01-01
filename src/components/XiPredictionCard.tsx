import { useEffect, useState } from 'react';
import { get, onValue, ref } from 'firebase/database';
import { ChevronRight, ClipboardList } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { PREDICTION_RESULT_VISIBLE_MS, isXiPredictableMatch } from '../utils/predictions';
import { XI_LOCK_BEFORE_KICKOFF_MS } from '../utils/xiPredictions';
import { localizeTeamName } from '../utils/localize';
import { getCurrentSeasonStartYear } from '../utils/seasons';
import { buildXiOutcome } from '../utils/xiOutcome';
import { fetchPlayerDirectory } from '../services/api';
import XiOutcomeCard from './XiOutcomeCard';
import type { MatchData, Player, XiPicksRecord, XiPredictionEntry, XiPredictionMeta, XiPredictionResult } from '../types';

interface XiPredictionCardProps {
    /** The match to predict; null shows only how the last prediction ended. */
    matchData: MatchData | null;
    /** False where the result of the last match has its own place. */
    showResult?: boolean;
    onOpenBuilder?: () => void;
}

const FENERBAHCE_ID = 3052;

/**
 * The home screen's İlk 11 tahmini card: a shortcut to the builder before the
 * lock, the fan's status until kickoff, and their result for a day after it.
 */
const XiPredictionCard = ({ matchData, showResult = true, onOpenBuilder }: XiPredictionCardProps) => {
    const { user } = useAuth();
    const [now, setNow] = useState(() => Date.now());
    const [entry, setEntry] = useState<XiPredictionEntry | null>(null);
    const [count, setCount] = useState(0);
    const [latestId, setLatestId] = useState<string | null>(null);
    const [latest, setLatest] = useState<{ meta: XiPredictionMeta; result: XiPredictionResult; entry: XiPredictionEntry; picks: XiPicksRecord | null } | null>(null);
    const [picks, setPicks] = useState<XiPicksRecord | null>(null);
    const [squad, setSquad] = useState<Player[]>([]);

    const matchId = matchData?.id != null ? String(matchData.id) : null;
    const predictable = isXiPredictableMatch(matchData);

    useEffect(() => {
        setNow(Date.now());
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
            .then(async ([metaSnapshot, resultSnapshot, entrySnapshot]) => {
                const meta = metaSnapshot.val() as XiPredictionMeta | null;
                const result = resultSnapshot.val() as XiPredictionResult | null;
                const own = entrySnapshot.val() as XiPredictionEntry | null;
                if (!meta || !result || own?.correct == null) {
                    if (active) setLatest(null);
                    return;
                }
                const season = meta.seasonStartYear ?? getCurrentSeasonStartYear(new Date(Number(meta.kickoffAt)));
                // Without the public totals the card still has its numbers.
                const totals = await get(ref(database, `cache/xiPicks/${season}/${latestId}`)).then((snapshot) => snapshot.val() as XiPicksRecord | null).catch(() => null);
                if (active) setLatest({ meta, result, entry: own, picks: totals });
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

    // Who starts is known here as soon as the lineup is out.
    const kickoffSeconds = matchData?.startTimestamp ?? 0;
    const hasEntry = entry !== null;
    useEffect(() => {
        setPicks(null);
        if (!matchId || !hasEntry) return;
        const season = getCurrentSeasonStartYear(new Date(kickoffSeconds * 1000));
        return onValue(ref(database, `cache/xiPicks/${season}/${matchId}`), (snapshot) => {
            setPicks(snapshot.val() as XiPicksRecord | null);
        }, () => setPicks(null));
    }, [hasEntry, kickoffSeconds, matchId]);

    const needsSquad = Boolean(picks?.starters || latest);
    useEffect(() => {
        if (!needsSquad) return;
        let active = true;
        fetchPlayerDirectory()
            .then((players) => { if (active) setSquad(players); })
            .catch((loadError) => console.error('Squad photos could not be loaded:', loadError));
        return () => {
            active = false;
        };
    }, [needsSquad]);

    const showLatest = Boolean(showResult && latest && now < Number(latest.meta.kickoffAt) + PREDICTION_RESULT_VISIBLE_MS);
    const kickoffMs = matchData ? matchData.startTimestamp * 1000 : 0;
    const locked = now >= kickoffMs - XI_LOCK_BEFORE_KICKOFF_MS;
    const showCurrent = Boolean(matchData && predictable && matchId !== latestId && (!locked || entry));
    const outcome = showCurrent ? buildXiOutcome(entry, picks, squad) : null;
    if (!showLatest && !showCurrent) return null;

    const opponent = matchData
        ? localizeTeamName((matchData.homeTeam.id === FENERBAHCE_ID ? matchData.awayTeam : matchData.homeTeam).name)
        : 'Rakip';

    return (
        <div>
            {showLatest && latest && (
                <XiOutcomeCard
                    title="İlk 11 Tahmini Sonucu"
                    subtitle={`Fenerbahçe - ${localizeTeamName(latest.meta.opponentName)}`}
                    correct={latest.entry.correct ?? 0}
                    points={latest.entry.points ?? 0}
                    outcome={buildXiOutcome(latest.entry, latest.picks, squad)}
                    footer={`${latest.result.predictions} tahmin · ortalama ${String(latest.result.averageCorrect).replace('.', ',')} doğru · ${latest.result.perfect} kişi 11'de 11`}
                />
            )}
            {outcome && (
                <XiOutcomeCard
                    title="İlk 11 Tahmini"
                    subtitle={`Fenerbahçe - ${opponent}`}
                    correct={outcome.correct}
                    points={outcome.points}
                    outcome={outcome}
                />
            )}
            {showCurrent && !outcome && (
                <section className="page-section" aria-label="İlk 11 tahmini">
                    <button
                        type="button"
                        onClick={onOpenBuilder}
                        disabled={locked || !onOpenBuilder}
                        className="flex w-full items-center gap-3 text-left transition-colors enabled:hover:bg-white/[0.03]"
                    >
                        <div className="rounded-full bg-white/10 p-2 text-yellow-400">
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
                            {count > 0 && <p className="text-xs text-slate-400">{count} kişi tahmin etti</p>}
                        </div>
                        {!locked && onOpenBuilder && <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />}
                    </button>
                    <p className="sr-only">Fenerbahçe - {opponent}</p>
                </section>
            )}
        </div>
    );
};

export default XiPredictionCard;
