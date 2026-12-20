import { useEffect, useState, type ReactNode } from 'react';
import { get, onValue, ref } from 'firebase/database';
import { CheckCircle, Minus, Plus, Target } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { localizeTeamName } from '../utils/localize';
import {
    PREDICTION_RESULT_VISIBLE_MS,
    clampGoals,
    isPredictableMatch,
    predictionPoints
} from '../utils/predictions';
import { submitScorePrediction } from '../services/api';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import type {
    MatchData,
    ScorePredictionEntry,
    ScorePredictionMeta,
    ScorePredictionResult,
    ScorePredictionValue
} from '../types';

interface ScorePredictionProps {
    matchData: MatchData | null;
}

const FENERBAHCE_ID = 3052;

const formatScore = (value: ScorePredictionValue, fenerbahceIsHome: boolean) => (
    fenerbahceIsHome ? `${value.fenerbahce}-${value.opponent}` : `${value.opponent}-${value.fenerbahce}`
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

const Counter = ({ label, value, onChange, disabled }: {
    label: string;
    value: number;
    onChange: (value: number) => void;
    disabled: boolean;
}) => (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
        <span className="max-w-full truncate text-xs font-semibold text-slate-300">{label}</span>
        <div className="flex items-center gap-2">
            <button
                type="button"
                onClick={() => onChange(clampGoals(value - 1))}
                disabled={disabled || value <= 0}
                aria-label={`${label} golünü azalt`}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-40"
            >
                <Minus className="h-4 w-4" />
            </button>
            <span className="w-8 text-center text-3xl font-black tabular-nums text-white" aria-live="polite">{value}</span>
            <button
                type="button"
                onClick={() => onChange(clampGoals(value + 1))}
                disabled={disabled}
                aria-label={`${label} golünü artır`}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-40"
            >
                <Plus className="h-4 w-4" />
            </button>
        </div>
    </div>
);

const CardShell = ({ subtitle, children }: { subtitle: string; children?: ReactNode }) => (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-md" aria-label="Skor tahmini">
        <div className="flex items-center gap-3 p-4">
            <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                <Target className="h-5 w-5" />
            </div>
            <div className="min-w-0 text-left">
                <h3 className="text-base font-bold text-white">Skor Tahmini</h3>
                <p className="truncate text-xs text-slate-400">{subtitle}</p>
            </div>
        </div>
        {children && <div className="border-t border-white/5 p-4">{children}</div>}
    </section>
);

const ScorePrediction = ({ matchData }: ScorePredictionProps) => {
    const { user, loading: authLoading, signInWithGoogle } = useAuth();
    const [now, setNow] = useState(() => Date.now());
    const [latestId, setLatestId] = useState<string | null>(null);
    const [latestMeta, setLatestMeta] = useState<ScorePredictionMeta | null>(null);
    const [latestResult, setLatestResult] = useState<ScorePredictionResult | null>(null);
    const [latestEntry, setLatestEntry] = useState<ScorePredictionEntry | null>(null);
    const [entry, setEntry] = useState<ScorePredictionEntry | null>(null);
    const [count, setCount] = useState(0);
    const [draft, setDraft] = useState<ScorePredictionValue>({ fenerbahce: 1, opponent: 0 });
    const [dirty, setDirty] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showSignIn, setShowSignIn] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const [signInSuccess, setSignInSuccess] = useState(false);

    const matchId = matchData?.id != null ? String(matchData.id) : null;
    const predictable = isPredictableMatch(matchData);

    useEffect(() => {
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
        Promise.all([
            get(ref(database, `predictions/matches/${latestId}/meta`)),
            get(ref(database, `predictions/matches/${latestId}/result`))
        ])
            .then(([metaSnapshot, resultSnapshot]) => {
                if (!active) return;
                setLatestMeta(metaSnapshot.val() as ScorePredictionMeta | null);
                setLatestResult(resultSnapshot.val() as ScorePredictionResult | null);
            })
            .catch((loadError) => console.error('Latest prediction result could not be loaded:', loadError));
        return () => {
            active = false;
        };
    }, [latestId]);

    useEffect(() => {
        if (!latestId || !user) {
            setLatestEntry(null);
            return;
        }
        let active = true;
        get(ref(database, `predictions/matches/${latestId}/entries/${user.uid}`))
            .then((snapshot) => {
                if (active) setLatestEntry(toEntry(snapshot.val()));
            })
            .catch((loadError) => console.error('Own prediction lookup failed:', loadError));
        return () => {
            active = false;
        };
    }, [latestId, user]);

    useEffect(() => {
        setDirty(false);
        setError(null);
        if (!matchId || !predictable || !user) {
            setEntry(null);
            return;
        }
        let active = true;
        get(ref(database, `predictions/matches/${matchId}/entries/${user.uid}`))
            .then((snapshot) => {
                if (!active) return;
                const value = toEntry(snapshot.val());
                setEntry(value);
                if (value) setDraft({ fenerbahce: value.fenerbahce, opponent: value.opponent });
            })
            .catch((loadError) => console.error('Own prediction lookup failed:', loadError));
        return () => {
            active = false;
        };
    }, [matchId, predictable, user]);

    useEffect(() => {
        if (!matchId || !predictable) return;
        return onValue(ref(database, `predictions/matches/${matchId}/count`), (snapshot) => {
            setCount(Number(snapshot.val()) || 0);
        }, () => setCount(0));
    }, [matchId, predictable]);

    if (authLoading) return null;

    const showLatest = Boolean(
        latestMeta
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
        && (!isLocked || entry)
    );

    if (!showLatest && !showCurrent) return null;

    const fenerbahceIsHome = matchData ? matchData.homeTeam.id === FENERBAHCE_ID : true;
    const opponentName = matchData
        ? localizeTeamName((fenerbahceIsHome ? matchData.awayTeam : matchData.homeTeam).name)
        : 'Rakip';

    const handleSubmit = async () => {
        if (!matchId || isLocked || submitting) return;
        if (!user) {
            setAuthError(null);
            setShowSignIn(true);
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            const saved = await submitScorePrediction(matchId, draft.fenerbahce, draft.opponent, await user.getIdToken());
            if (!entry) setCount((value) => value + 1);
            setEntry(saved);
            setDirty(false);
        } catch (submitError) {
            setError(submitError instanceof Error ? submitError.message : 'Tahmin kaydedilemedi.');
        } finally {
            setSubmitting(false);
        }
    };

    const latestCard = showLatest && latestMeta && latestResult && latestEntry ? (() => {
        const points = latestEntry.points ?? predictionPoints(latestEntry, latestResult);
        const home = latestMeta.fenerbahceIsHome;
        return (
            <CardShell subtitle={`Fenerbahçe - ${localizeTeamName(latestMeta.opponentName)} sonuçlandı`}>
                <div className="flex items-center justify-between gap-3">
                    <div className="text-sm text-slate-300">
                        <p>Tahminin <span className="font-black text-white">{formatScore(latestEntry, home)}</span></p>
                        <p>Sonuç <span className="font-black text-white">{formatScore(latestResult, home)}</span></p>
                    </div>
                    <span className={`rounded-xl px-3 py-2 text-lg font-black ${points > 0 ? 'bg-green-500/15 text-green-300' : 'bg-white/5 text-slate-400'}`}>
                        +{points} puan
                    </span>
                </div>
                <p className="mt-3 text-[11px] text-slate-500">
                    {latestResult.predictions} tahmin · {latestResult.exact} tam skor · Tam skor 3, doğru sonuç 1 puan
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
        setDraft((current) => (isFenerbahce ? { ...current, fenerbahce: value } : { ...current, opponent: value }));
        setDirty(true);
    };
    const savedLine = entry ? `Tahminin ${formatScore(entry, fenerbahceIsHome)}` : null;
    const subtitle = isLocked
        ? `${savedLine ?? ''} · Maç sonunda puanlanacak`.replace(/^ · /, '')
        : entry
            ? `${savedLine} · Maç başına kadar değiştirebilirsin`
            : !user ? 'Tahmin için giriş yap' : 'Maç başlayınca kilitlenir';

    const currentCard = showCurrent && matchData ? (
        <CardShell subtitle={subtitle}>
            {!isLocked && (
                <>
                    <div className="flex items-center justify-between gap-2">
                        <Counter label={homeLabel} value={homeValue} onChange={(value) => setSide('home', value)} disabled={submitting} />
                        <span className="pt-6 text-xl font-black text-slate-500">-</span>
                        <Counter label={awayLabel} value={awayValue} onChange={(value) => setSide('away', value)} disabled={submitting} />
                    </div>
                    <button
                        type="button"
                        onClick={() => void handleSubmit()}
                        disabled={submitting || (Boolean(entry) && !dirty)}
                        className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 text-sm font-bold text-black transition-colors hover:bg-yellow-300 disabled:bg-white/10 disabled:text-slate-400"
                    >
                        {entry && !dirty && <CheckCircle className="h-4 w-4" />}
                        {submitting ? 'Kaydediliyor...' : entry ? (dirty ? 'Tahmini güncelle' : 'Tahmin kaydedildi') : 'Tahmin et'}
                    </button>
                    {error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}
                </>
            )}
            <p className={`text-[11px] text-slate-500 ${isLocked ? '' : 'mt-3'}`}>
                Fenerbahçe - {opponentName} · {count} tahmin · Tam skor 3, doğru sonuç 1 puan
            </p>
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
            <div className="space-y-3">
                {latestCard}
                {currentCard}
            </div>
        </>
    );
};

export default ScorePrediction;
