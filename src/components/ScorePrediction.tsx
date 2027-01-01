import { useEffect, useRef, useState, type ReactNode } from 'react';
import { get, onValue, ref } from 'firebase/database';
import { CheckCircle, Equal, Minus, Plus, Target } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { localizeTeamName } from '../utils/localize';
import {
    PREDICTION_RESULT_VISIBLE_MS,
    clampGoals,
    isPredictableMatch,
    predictionPoints,
    predictionVerdict
} from '../utils/predictions';
import { submitScorePrediction } from '../services/api';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import PredictionHowTo from './PredictionHowTo';
import TeamLogo from './TeamLogo';
import type {
    MatchData,
    ScorePredictionDistribution,
    ScorePredictionEntry,
    ScorePredictionMeta,
    ScorePredictionResult,
    ScorePredictionValue
} from '../types';
import { errorText } from '../utils/errorText';

interface ScorePredictionProps {
    /** The match to predict; null shows only how the last prediction ended. */
    matchData: MatchData | null;
    /** False where the result of the last match has its own place. */
    showResult?: boolean;
    /** The league tab shows its own explainer, so it hides this one. */
    showHowTo?: boolean;
}

const FENERBAHCE_ID = 3052;
const FIRST_DRAFT: ScorePredictionValue = { fenerbahce: 1, opponent: 0 };

const formatScore = (value: ScorePredictionValue, fenerbahceIsHome: boolean) => (
    fenerbahceIsHome ? `${value.fenerbahce}-${value.opponent}` : `${value.opponent}-${value.fenerbahce}`
);

const isSameScore = (left: ScorePredictionValue, right: ScorePredictionValue | null) => (
    right !== null && left.fenerbahce === right.fenerbahce && left.opponent === right.opponent
);

const toEntry = (value: unknown): ScorePredictionEntry | null => {
    if (!value || typeof value !== 'object') return null;
    const entry = value as Partial<ScorePredictionEntry>;
    const fenerbahce = Number(entry.fenerbahce);
    const opponent = Number(entry.opponent);
    if (!Number.isInteger(fenerbahce) || !Number.isInteger(opponent)) return null;
    return {
        fenerbahce,
        opponent,
        updatedAt: Number(entry.updatedAt) || undefined,
        points: Number.isFinite(Number(entry.points)) ? Number(entry.points) : undefined
    };
};

const toDistribution = (value: unknown): ScorePredictionDistribution | null => {
    if (!value || typeof value !== 'object') return null;
    const raw = value as Partial<ScorePredictionDistribution>;
    const total = Number(raw.total) || 0;
    if (total <= 0) return null;
    const rawScores = (Array.isArray(raw.topScores) ? raw.topScores : Object.values(raw.topScores || {})) as Array<Partial<ScorePredictionValue & { count: number }> | null>;
    const topScores = rawScores
        .map((score) => ({ fenerbahce: Number(score?.fenerbahce) || 0, opponent: Number(score?.opponent) || 0, count: Number(score?.count) || 0 }))
        .filter((score) => score.count > 0);
    return {
        total,
        fenerbahce: Number(raw.fenerbahce) || 0,
        draw: Number(raw.draw) || 0,
        opponent: Number(raw.opponent) || 0,
        topScores
    };
};

const percent = (count: number, total: number) => Math.round((count / total) * 100);

const DistributionView = ({ distribution, opponentName, opponentId, fenerbahceIsHome }: {
    distribution: ScorePredictionDistribution;
    opponentName: string;
    opponentId: number | null;
    fenerbahceIsHome: boolean;
}) => {
    const { total } = distribution;
    const mostWritten = distribution.topScores?.[0];
    const row = 'flex items-center gap-3 border-t border-white/5 py-2.5';
    const outcomes = [
        {
            key: 'fenerbahce', label: 'Fenerbahçe kazanır', count: distribution.fenerbahce, tone: 'text-yellow-400',
            mark: <TeamLogo teamId={FENERBAHCE_ID} name="Fenerbahçe" wrapperClassName="h-6 w-6 shrink-0" />
        },
        {
            key: 'draw', label: 'Berabere biter', count: distribution.draw, tone: 'text-slate-300',
            mark: <span className="flex h-6 w-6 shrink-0 items-center justify-center text-slate-400"><Equal className="h-4 w-4" aria-hidden="true" /></span>
        },
        {
            key: 'opponent', label: `${opponentName} kazanır`, count: distribution.opponent, tone: 'text-slate-300',
            mark: <TeamLogo teamId={opponentId} name={opponentName} wrapperClassName="h-6 w-6 shrink-0" />
        }
    ];
    return (
        <div aria-label="Tahmin dağılımı">
            <p className="mb-2 text-sm font-semibold text-white">Taraftar ne dedi?</p>
            {outcomes.map(({ key, label, count, tone, mark }) => (
                <div key={key} className={row}>
                    {mark}
                    <span className="min-w-0 flex-1 text-sm font-semibold text-white">{label}</span>
                    <span className={`text-sm font-bold tabular-nums ${tone}`}>%{percent(count, total)}</span>
                </div>
            ))}
            {mostWritten && (
                <div className={row}>
                    <span className="min-w-0 flex-1 text-sm text-slate-400">En çok yazılan skor</span>
                    <span className="text-xs text-slate-400">{mostWritten.count} kişi</span>
                    <span className="text-sm font-bold tabular-nums text-white">{formatScore(mostWritten, fenerbahceIsHome)}</span>
                </div>
            )}
        </div>
    );
};

const Counter = ({ label, value, onChange, disabled }: {
    label: string;
    value: number;
    onChange: (value: number) => void;
    disabled: boolean;
}) => (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
        <span className="max-w-full truncate text-xs font-semibold text-slate-300">{label}</span>
        <div className="flex items-center gap-2 max-[359px]:gap-1">
            <button
                type="button"
                onClick={() => onChange(clampGoals(value - 1))}
                disabled={disabled || value <= 0}
                aria-label={`${label} golünü azalt`}
                className="flex h-11 w-11 max-[359px]:h-10 max-[359px]:w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white transition-colors hover:bg-white/10 disabled:opacity-40"
            >
                <Minus className="h-4 w-4" />
            </button>
            <span className="w-8 text-center text-2xl font-bold tabular-nums text-white" aria-live="polite">{value}</span>
            <button
                type="button"
                onClick={() => onChange(clampGoals(value + 1))}
                disabled={disabled}
                aria-label={`${label} golünü artır`}
                className="flex h-11 w-11 max-[359px]:h-10 max-[359px]:w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white transition-colors hover:bg-white/10 disabled:opacity-40"
            >
                <Plus className="h-4 w-4" />
            </button>
        </div>
    </div>
);

const CardShell = ({ title = 'Skor Tahmini', subtitle, children }: { title?: string; subtitle: string; children?: ReactNode }) => (
    <section className="page-section" aria-label={title}>
        <div className="flex items-center gap-3">
            <div className="rounded-full bg-white/10 p-2 text-yellow-400">
                <Target className="h-5 w-5" />
            </div>
            <div className="min-w-0 text-left">
                <h3 className="text-base font-bold text-white">{title}</h3>
                <p className="truncate text-xs text-slate-400">{subtitle}</p>
            </div>
        </div>
        {children && <div className="pt-4">{children}</div>}
    </section>
);

const ScorePrediction = ({ matchData, showResult = true, showHowTo = true }: ScorePredictionProps) => {
    const { user, loading: authLoading, signInWithGoogle } = useAuth();
    const [now, setNow] = useState(() => Date.now());
    const [latestId, setLatestId] = useState<string | null>(null);
    const [latestMeta, setLatestMeta] = useState<ScorePredictionMeta | null>(null);
    const [latestResult, setLatestResult] = useState<ScorePredictionResult | null>(null);
    const [latestOwn, setLatestOwn] = useState<{ uid: string; entry: ScorePredictionEntry | null } | null>(null);
    const [entry, setEntry] = useState<ScorePredictionEntry | null>(null);
    const [count, setCount] = useState(0);
    const [distribution, setDistribution] = useState<ScorePredictionDistribution | null>(null);
    const [draft, setDraft] = useState<ScorePredictionValue>(FIRST_DRAFT);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showSignIn, setShowSignIn] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const [signInSuccess, setSignInSuccess] = useState(false);

    const matchId = matchData?.id != null ? String(matchData.id) : null;
    const predictable = isPredictableMatch(matchData);

    useEffect(() => {
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => onValue(ref(database, 'predictions/latest'), (snapshot) => {
        setLatestId(snapshot.exists() ? String(snapshot.val()) : null);
    }, () => setLatestId(null)), []);

    useEffect(() => {
        if (!latestId) {
            setLatestMeta(null);
            setLatestResult(null);
            return;
        }
        let active = true;
        setLatestResult(null);
        get(ref(database, `predictions/matches/${latestId}/meta`))
            .then((snapshot) => {
                if (active) setLatestMeta(snapshot.val() as ScorePredictionMeta | null);
            })
            .catch((loadError) => console.error('Latest prediction result could not be loaded:', loadError));
        // A result can still be corrected in the minutes after the whistle.
        const stop = onValue(ref(database, `predictions/matches/${latestId}/result`), (snapshot) => {
            setLatestResult(snapshot.val() as ScorePredictionResult | null);
        }, (loadError) => console.error('Latest prediction result could not be loaded:', loadError));
        return () => {
            active = false;
            stop();
        };
    }, [latestId]);

    useEffect(() => {
        if (!latestId || !user) {
            setLatestOwn(null);
            return;
        }
        return onValue(ref(database, `predictions/matches/${latestId}/entries/${user.uid}`), (snapshot) => {
            setLatestOwn({ uid: user.uid, entry: toEntry(snapshot.val()) });
        }, (loadError) => console.error('Own prediction lookup failed:', loadError));
    }, [latestId, user]);

    // Coming back to the page reads the saved score again; a score not saved yet stays.
    const uid = user?.uid;
    const latestEntry = latestOwn && latestOwn.uid === uid ? latestOwn.entry : null;
    const draftKeyRef = useRef<string | null>(null);
    const draftUidRef = useRef(uid);
    const draftMatchRef = useRef(matchId);
    const dirtyRef = useRef(false);

    useEffect(() => {
        const draftKey = `${matchId}/${uid ?? ''}`;
        if (draftKeyRef.current !== draftKey) {
            draftKeyRef.current = draftKey;
            dirtyRef.current = false;
            setEntry(null);
            // Signing in keeps the score just chosen; another account or the next match never sees it.
            const isOther = (before: string | null | undefined, after: string | null | undefined) => Boolean(before) && before !== after;
            if (isOther(draftUidRef.current, uid) || isOther(draftMatchRef.current, matchId)) setDraft(FIRST_DRAFT);
            draftUidRef.current = uid;
            draftMatchRef.current = matchId;
        }
        setError(null);
        if (!matchId || !predictable || !uid) {
            setEntry(null);
            return;
        }
        let active = true;
        get(ref(database, `predictions/matches/${matchId}/entries/${uid}`))
            .then((snapshot) => {
                if (!active) return;
                const value = toEntry(snapshot.val());
                setEntry(value);
                if (value && !dirtyRef.current) setDraft({ fenerbahce: value.fenerbahce, opponent: value.opponent });
            })
            .catch((loadError) => console.error('Own prediction lookup failed:', loadError));
        return () => {
            active = false;
        };
    }, [matchId, predictable, uid]);

    useEffect(() => {
        if (!matchId || !predictable) return;
        return onValue(ref(database, `predictions/matches/${matchId}/count`), (snapshot) => {
            setCount(Number(snapshot.val()) || 0);
        }, () => setCount(0));
    }, [matchId, predictable]);

    const kickoffPassed = matchData ? now >= matchData.startTimestamp * 1000 : false;
    useEffect(() => {
        if (!matchId || !predictable || !kickoffPassed) {
            setDistribution(null);
            return;
        }
        return onValue(ref(database, `predictions/matches/${matchId}/distribution`), (snapshot) => {
            setDistribution(toDistribution(snapshot.val()));
        }, () => setDistribution(null));
    }, [matchId, predictable, kickoffPassed]);

    const showLatest = Boolean(
        showResult
        && latestMeta
        && latestResult
        && latestEntry
        && now < Number(latestMeta.kickoffAt) + PREDICTION_RESULT_VISIBLE_MS
    );
    const kickoffMs = matchData ? matchData.startTimestamp * 1000 : 0;
    const isLocked = now >= kickoffMs;
    const showCurrent = Boolean(
        matchData
        && predictable
        && matchId !== latestId
        && (!isLocked || entry || distribution)
    );

    if (!showLatest && !showCurrent) return null;

    const fenerbahceIsHome = matchData ? matchData.homeTeam.id === FENERBAHCE_ID : true;
    const opponentName = matchData
        ? localizeTeamName((fenerbahceIsHome ? matchData.awayTeam : matchData.homeTeam).name)
        : 'Rakip';

    const opponentId = matchData ? (fenerbahceIsHome ? matchData.awayTeam : matchData.homeTeam).id : null;

    const handleSubmit = async () => {
        if (!matchId || isLocked || submitting || authLoading) return;
        if (!user) {
            setAuthError(null);
            setShowSignIn(true);
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            const saved = await submitScorePrediction(matchId, draft.fenerbahce, draft.opponent, await user.getIdToken());
            setEntry(saved);
            dirtyRef.current = false;
        } catch (submitError) {
            setError(errorText(submitError, 'Tahmin kaydedilemedi.'));
        } finally {
            setSubmitting(false);
        }
    };

    const latestCard = showLatest && latestMeta && latestResult && latestEntry ? (() => {
        const points = latestEntry.points ?? predictionPoints(latestEntry, latestResult);
        const home = latestMeta.fenerbahceIsHome;
        const teams = ['Fenerbahçe', localizeTeamName(latestMeta.opponentName)];
        if (!home) teams.reverse();
        return (
            <CardShell title="Skor Tahmini Sonucu" subtitle={teams.join(' - ')}>
                <div className="flex items-center justify-between gap-3">
                    <div className="text-sm text-slate-300">
                        <p>Tahminin <span className="font-bold text-white">{formatScore(latestEntry, home)}</span></p>
                        <p>{latestResult.extraTimeScore ? '90 dakika sonucu' : 'Sonuç'} <span className="font-bold text-white">{formatScore(latestResult, home)}</span></p>
                        {latestResult.extraTimeScore && (
                            <p className="text-xs text-slate-400">Uzatma sonunda {formatScore(latestResult.extraTimeScore, home)}</p>
                        )}
                    </div>
                    <div className="shrink-0 text-right">
                        <p className={`text-base font-bold leading-5 ${points > 0 ? 'text-white' : 'text-slate-400'}`}>
                            {predictionVerdict(points)}
                        </p>
                        <p className={`text-sm font-bold ${points > 0 ? 'text-yellow-400' : 'text-slate-400'}`}>
                            +{points} puan
                        </p>
                    </div>
                </div>
                <p className="mt-3 text-xs text-slate-400">
                    {latestResult.predictions} tahmin · {latestResult.exact} tam skor
                </p>
            </CardShell>
        );
    })() : null;

    const homeLabel = matchData ? localizeTeamName(matchData.homeTeam.name) : '';
    const awayLabel = matchData ? localizeTeamName(matchData.awayTeam.name) : '';
    const homeValue = fenerbahceIsHome ? draft.fenerbahce : draft.opponent;
    const awayValue = fenerbahceIsHome ? draft.opponent : draft.fenerbahce;
    const setSide = (side: 'home' | 'away', value: number) => {
        const isFenerbahce = (side === 'home') === fenerbahceIsHome;
        const next = isFenerbahce ? { ...draft, fenerbahce: value } : { ...draft, opponent: value };
        setDraft(next);
        dirtyRef.current = !isSameScore(next, entry);
    };
    // Going back to the saved score leaves nothing to save.
    const unchanged = isSameScore(draft, entry);
    const savedLine = entry ? `Tahminin ${formatScore(entry, fenerbahceIsHome)}` : null;
    const subtitle = isLocked
        ? `${savedLine ?? 'Tahminler kilitlendi'} · Maç sonunda puanlanacak`
        : entry
            ? `${savedLine} · Maç başına kadar değiştirebilirsin`
            : !user && !authLoading ? 'Tahmin için giriş yap' : 'Maç başlayınca kilitlenir';

    const currentCard = showCurrent && matchData ? (
        <CardShell subtitle={subtitle}>
            {isLocked && distribution && (
                <DistributionView distribution={distribution} opponentName={opponentName} opponentId={opponentId} fenerbahceIsHome={fenerbahceIsHome} />
            )}
            {!isLocked && (
                <>
                    <div className="flex items-center justify-between gap-2">
                        <Counter label={homeLabel} value={homeValue} onChange={(value) => setSide('home', value)} disabled={submitting} />
                        <span className="pt-6 text-lg font-bold text-slate-400">-</span>
                        <Counter label={awayLabel} value={awayValue} onChange={(value) => setSide('away', value)} disabled={submitting} />
                    </div>
                    <p className="mt-3 text-center text-xs text-slate-400">90 dakika sonucu</p>
                    <button
                        type="button"
                        onClick={() => void handleSubmit()}
                        disabled={submitting || authLoading || unchanged}
                        className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-yellow-400 px-4 text-sm font-bold text-black transition-colors hover:bg-yellow-300 disabled:bg-white/10 disabled:text-slate-400"
                    >
                        {unchanged && <CheckCircle className="h-4 w-4" />}
                        {submitting ? 'Kaydediliyor...' : unchanged ? 'Tahmin kaydedildi' : entry ? 'Tahmini güncelle' : 'Tahmin et'}
                    </button>
                    {error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}
                </>
            )}
            <p className={`text-xs text-slate-400 ${isLocked ? '' : 'mt-3'}`}>
                {isLocked && distribution ? distribution.total : count} kişi tahmin etti
            </p>
            {!isLocked && showHowTo && (
                <div className="mt-2 border-t border-white/5 pt-1">
                    <PredictionHowTo compact />
                </div>
            )}
        </CardShell>
    ) : null;

    return (
        <>
            <GoogleSignInModal
                open={showSignIn}
                title="Skor Tahmini"
                heading="Tahmin için giriş yap"
                description="Google hesabınla giriş yap, skoru tahmin et ve Tahmin Ligi'nde yarış."
                icon={<Target className="h-8 w-8 text-yellow-400" />}
                authError={authError}
                onClose={() => {
                    setShowSignIn(false);
                    setAuthError(null);
                    setSignInSuccess(false);
                }}
            >
                {signInSuccess ? (
                    <div className="flex flex-col items-center gap-2 py-2">
                        <CheckCircle className="h-10 w-10 text-green-400" />
                        <p className="font-semibold text-green-400">Giriş başarılı!</p>
                    </div>
                ) : (
                    <GoogleSignInButton
                        onClick={async () => {
                            try {
                                const outcome = await signInWithGoogle();
                                if (outcome !== 'cancelled') {
                                    setAuthError(null);
                                    setSignInSuccess(true);
                                    setTimeout(() => {
                                        setShowSignIn(false);
                                        setSignInSuccess(false);
                                    }, 1200);
                                }
                            } catch (signInError) {
                                setAuthError(getSignInErrorMessage(signInError));
                            }
                        }}
                    />
                )}
            </GoogleSignInModal>
            <div>
                {latestCard}
                {currentCard}
            </div>
        </>
    );
};

export default ScorePrediction;
