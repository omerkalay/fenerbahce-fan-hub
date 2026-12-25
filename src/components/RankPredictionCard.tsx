import { useEffect, useId, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { CheckCircle, ChevronDown, Flag } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { submitRankPrediction } from '../services/api';
import {
    DEFAULT_TEAM_COUNT,
    RANK_ROUNDS,
    formatRankDeadline,
    getRankRoundState,
    type RankRoundId
} from '../utils/rankPredictions';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import type { RankPredictionResult } from '../types';

const FENERBAHCE_ESPN_ID = '436';

interface OwnEntry {
    rank: number;
    points?: number;
}

interface Pick {
    rank: number;
    count: number;
}

const toEntry = (value: unknown): OwnEntry | null => {
    const entry = value as Partial<OwnEntry> | null;
    const rank = Number(entry?.rank);
    if (!Number.isInteger(rank) || rank < 1) return null;
    return { rank, points: entry?.points == null ? undefined : Number(entry.points) };
};

/** Realtime Database may return numeric keys as a sparse array. */
const toPicks = (value: unknown): Pick[] => Object.entries((value as { picks?: Record<string, number> } | null)?.picks || {})
    .map(([rank, count]) => ({ rank: Number(rank), count: Number(count) || 0 }))
    .filter((pick) => pick.count > 0)
    .sort((left, right) => right.count - left.count || left.rank - right.rank);

const useValue = <T,>(path: string | null, parse: (value: unknown) => T): T | null => {
    const [state, setState] = useState<{ path: string; value: T } | null>(null);
    useEffect(() => {
        if (!path) return;
        return onValue(
            ref(database, path),
            (snapshot) => setState({ path, value: parse(snapshot.val()) }),
            () => setState(null)
        );
    }, [path, parse]);
    return state && state.path === path ? state.value : null;
};

const toResult = (value: unknown) => (value as RankPredictionResult | null);
const toCount = (value: unknown) => Number(value) || 0;
const toLeague = (value: unknown) => {
    const rows = Object.values((value || {}) as Record<string, { rank?: number; matches?: number; team?: { id?: string } }>).filter(Boolean);
    const own = rows.find((row) => String(row.team?.id) === FENERBAHCE_ESPN_ID);
    return { teamCount: rows.length || DEFAULT_TEAM_COUNT, currentRank: own?.matches ? Number(own.rank) || null : null };
};

/**
 * "Bu sezon kaçıncı oluruz?": opens by itself twice a season, keeps the fan's
 * answer in view until the league ends, then shows the points it earned.
 */
const RankPredictionCard = () => {
    const { user, loading: authLoading, signInWithGoogle } = useAuth();
    const [now, setNow] = useState(() => Date.now());
    const [picked, setPicked] = useState<number | null>(null);
    const [editing, setEditing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [expanded, setExpanded] = useState(false);
    const [showSignIn, setShowSignIn] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const panelId = useId();

    useEffect(() => {
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, []);

    const { seasonStartYear, open, closed } = getRankRoundState(now);
    const active = Boolean(open || closed);
    const root = `predictions/rank/${seasonStartYear}`;
    const entryPath = (round: RankRoundId) => (active && user ? `${root}/rounds/${round}/entries/${user.uid}` : null);
    const entries: Record<RankRoundId, OwnEntry | null> = {
        summer: useValue(entryPath('summer'), toEntry),
        winter: useValue(entryPath('winter'), toEntry)
    };
    const result = useValue(active ? `${root}/result` : null, toResult);
    const count = useValue(open ? `${root}/rounds/${open.id}/count` : null, toCount) ?? 0;
    const picks = useValue(!open && closed ? `${root}/rounds/${closed.id}/distribution` : null, toPicks) ?? [];
    const league = useValue(open ? `cache/dataSnapshots/${seasonStartYear}/standings/data/rows` : null, toLeague);

    if (authLoading || !active) return null;

    const answered = RANK_ROUNDS.filter((round) => entries[round.id]);
    if (!open && answered.length === 0 && picks.length === 0) return null;

    const entry = open ? entries[open.id] : null;
    const selected = picked ?? entry?.rank ?? null;
    const choosing = Boolean(open && (!entry || editing));
    const total = picks.reduce((sum, pick) => sum + pick.count, 0);
    const points = answered.reduce((sum, round) => sum + (entries[round.id]?.points ?? 0), 0);
    const answers = answered.map((round) => `${round.id === 'summer' ? 'Eylül' : 'Şubat'} tahminin ${entries[round.id]?.rank}.`).join(' · ');

    const subtitle = open
        ? `${formatRankDeadline(open.closesAt)} gecesine kadar açık`
        : result
            ? `Fenerbahçe ligi ${result.rank}. bitirdi`
            : answers || 'Tahminler kapandı';

    const handleSubmit = async () => {
        if (!open || selected == null || submitting) return;
        if (!user) {
            setAuthError(null);
            setShowSignIn(true);
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            await submitRankPrediction(selected, await user.getIdToken());
            setPicked(null);
            setEditing(false);
        } catch (submitError) {
            setError(submitError instanceof Error ? submitError.message : 'Tahmin kaydedilemedi.');
        } finally {
            setSubmitting(false);
        }
    };

    const header = (
        <>
            <div className="rounded-full bg-white/10 p-2 text-yellow-400">
                <Flag className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 text-left">
                <h3 className="text-base font-bold text-white">Bu sezon kaçıncı oluruz?</h3>
                <p className="truncate text-xs text-slate-400">{subtitle}</p>
            </div>
        </>
    );

    return (
        <section className="page-section" aria-label="Sezon sonu tahmini">
            <GoogleSignInModal
                open={showSignIn}
                title="Sezon Sonu Tahmini"
                heading="Tahmin için giriş yap"
                description="Google hesabınla giriş yap, sezon sonu sırasını tahmin et ve Tahmin Ligi'nde yarış."
                icon={<Flag className="h-8 w-8 text-yellow-400" />}
                authError={authError}
                onClose={() => {
                    setShowSignIn(false);
                    setAuthError(null);
                }}
            >
                <GoogleSignInButton
                    onClick={async () => {
                        try {
                            if (await signInWithGoogle() !== 'cancelled') setShowSignIn(false);
                        } catch (signInError) {
                            setAuthError(getSignInErrorMessage(signInError));
                        }
                    }}
                />
            </GoogleSignInModal>

            {!open && picks.length > 0 ? (
                <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    className="flex w-full items-center gap-3"
                >
                    {header}
                    {result && answered.length > 0 && <PointsPill points={points} />}
                    <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
            ) : (
                <div className="flex items-center gap-3">
                    {header}
                    {open && entry && !editing && (
                        <button
                            type="button"
                            onClick={() => setEditing(true)}
                            className="tap-area shrink-0 text-xs font-semibold text-yellow-300 transition-colors hover:text-yellow-200"
                        >
                            Değiştir
                        </button>
                    )}
                    {result && answered.length > 0 && <PointsPill points={points} />}
                </div>
            )}

            {choosing && open && (
                <div className="pt-4">
                    <div className="grid grid-cols-6 justify-items-center gap-y-2" role="radiogroup" aria-label="Sezon sonu sırası">
                        {Array.from({ length: league?.teamCount ?? DEFAULT_TEAM_COUNT }, (_, index) => index + 1).map((rank) => (
                            <button
                                key={rank}
                                type="button"
                                role="radio"
                                aria-checked={selected === rank}
                                aria-label={`${rank}. sıra`}
                                disabled={submitting}
                                onClick={() => setPicked(rank)}
                                className={`h-11 w-11 rounded-full text-base font-black tabular-nums transition-colors ${selected === rank ? 'bg-yellow-400 text-black' : 'text-slate-300 hover:bg-white/10'}`}
                            >
                                {rank}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => void handleSubmit()}
                        disabled={submitting || selected == null}
                        className="mt-4 flex min-h-11 w-full items-center justify-center rounded-2xl bg-yellow-400 px-4 text-sm font-bold text-black transition-colors hover:bg-yellow-300 disabled:bg-white/10 disabled:text-slate-400"
                    >
                        {submitting ? 'Kaydediliyor...' : selected == null ? 'Bir sıra seç' : `${selected}. oluruz`}
                    </button>
                    {error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}
                </div>
            )}
            {open && entry && !editing && (
                <p className="mt-3 flex items-center gap-2 text-sm text-white">
                    <CheckCircle className="h-4 w-4 text-yellow-400" />
                    Tahminin <span className="font-black text-yellow-300">{entry.rank}.</span>
                </p>
            )}
            {open && (
                <p className="mt-3 text-[11px] text-slate-500">
                    {league?.currentRank ? `Şu an ${league.currentRank}. sırada · ` : ''}
                    {count > 0 ? `${count} kişi tahmin etti · ` : ''}
                    Doğru sıra {open.exact}, bir sıra farkla {open.near} puan
                </p>
            )}

            {!open && expanded && picks.length > 0 && (
                <div id={panelId} className="pt-4">
                    {result && answers && <p className="mb-3 text-xs text-slate-300">{answers}</p>}
                    <p className="mb-2 text-xs font-semibold text-slate-300">Taraftar ne dedi?</p>
                    <ul className="space-y-2">
                        {picks.slice(0, 5).map((pick) => (
                            <li key={pick.rank} className="flex items-center gap-3 text-xs">
                                <span className="w-6 text-right font-black tabular-nums text-white">{pick.rank}.</span>
                                <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                                    <span className="block h-full rounded-full bg-yellow-400" style={{ width: `${(pick.count / total) * 100}%` }} />
                                </span>
                                <span className="w-10 text-right font-bold tabular-nums text-slate-300">%{Math.round((pick.count / total) * 100)}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-[11px] text-slate-500">
                        {total} kişi tahmin etti{result ? '' : ' · Puanlar lig bitince eklenir'}
                    </p>
                </div>
            )}
        </section>
    );
};

const PointsPill = ({ points }: { points: number }) => (
    <span className={`shrink-0 rounded-lg px-2 py-1 text-xs font-black ${points > 0 ? 'bg-green-500/15 text-green-300' : 'bg-white/5 text-slate-400'}`}>
        +{points}
    </span>
);

export default RankPredictionCard;
