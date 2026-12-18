import { useEffect, useMemo, useRef, useState } from 'react';
import { get, onValue, ref } from 'firebase/database';
import { Award, CheckCircle } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { localizePlayerName } from '../utils/playerDisplay';
import { buildSquadPhotoMaps, findPlayerPhoto, type SquadPhotoMaps } from '../utils/squadPhotoLookup';
import { fetchSquad, submitMotmVote } from '../services/api';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import MatchEventIcon from './MatchEventIcon';
import PlayerImage from './PlayerImage';
import type { MotmBallot, MotmCandidate, MotmResult } from '../types';

export interface ManOfTheMatchPreview {
    ballot: MotmBallot;
    votes: Record<string, number>;
    userVote: string | null;
    result?: MotmResult | null;
}

interface ManOfTheMatchProps {
    /** Kickoff of the match the dashboard shows; a closed ballot stays visible until then. */
    hideAfterMs?: number | null;
    preview?: ManOfTheMatchPreview;
}

const EMPTY_PHOTO_MAPS: SquadPhotoMaps = { byName: {}, byAlias: {} };

const formatCloseTime = (value: number) => new Date(value).toLocaleString('tr-TR', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit'
});

const shortName = (name: string) => {
    const parts = localizePlayerName(name).split(' ').filter(Boolean);
    return parts.length > 1 ? parts[parts.length - 1] : parts[0] || name;
};

const ContributionIcons = ({ candidate }: { candidate: MotmCandidate }) => {
    const items = [
        ...Array.from({ length: candidate.goals }, (_, index) => <MatchEventIcon key={`g${index}`} event={{ isGoal: true }} className="h-3.5 w-3.5" />),
        ...Array.from({ length: candidate.assists }, (_, index) => (
            <span key={`a${index}`} className="rounded bg-sky-400/15 px-1 text-[9px] font-black leading-[14px] text-sky-300">A</span>
        )),
        ...Array.from({ length: candidate.yellowCards }, (_, index) => <MatchEventIcon key={`y${index}`} event={{ isYellowCard: true }} className="h-3.5 w-3.5" />),
        ...Array.from({ length: candidate.redCards }, (_, index) => <MatchEventIcon key={`r${index}`} event={{ isRedCard: true }} className="h-3.5 w-3.5" />)
    ];
    if (items.length === 0) return null;
    return <span className="flex flex-wrap items-center justify-center gap-0.5">{items}</span>;
};

const ManOfTheMatch = ({ hideAfterMs = null, preview }: ManOfTheMatchProps) => {
    const { user, loading: authLoading, signInWithGoogle } = useAuth();
    const [matchId, setMatchId] = useState<string | null>(preview?.ballot.matchId ?? null);
    const [ballot, setBallot] = useState<MotmBallot | null>(preview?.ballot ?? null);
    const [votes, setVotes] = useState<Record<string, number>>(preview?.votes ?? {});
    const [userVote, setUserVote] = useState<string | null>(preview?.userVote ?? null);
    const [result, setResult] = useState<MotmResult | null>(preview?.result ?? null);
    const [photoMaps, setPhotoMaps] = useState<SquadPhotoMaps>(EMPTY_PHOTO_MAPS);
    const [isExpanded, setIsExpanded] = useState(true);
    const [showOthers, setShowOthers] = useState(false);
    const [showSignIn, setShowSignIn] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const [signInSuccess, setSignInSuccess] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    const voteBlockedUntil = useRef(0);

    useEffect(() => {
        if (!preview) return;
        setMatchId(preview.ballot.matchId);
        setBallot(preview.ballot);
        setVotes(preview.votes);
        setUserVote(preview.userVote);
        setResult(preview.result ?? null);
    }, [preview]);

    useEffect(() => {
        if (preview) return;
        return onValue(ref(database, 'motm/current'), (snapshot) => {
            const value = snapshot.val();
            setMatchId(value ? String(value) : null);
        }, () => setMatchId(null));
    }, [preview]);

    useEffect(() => {
        if (preview || !matchId) return;
        const unsubscribeBallot = onValue(ref(database, `motm/matches/${matchId}/ballot`), (snapshot) => {
            setBallot(snapshot.val() as MotmBallot | null);
        }, () => setBallot(null));
        const unsubscribeVotes = onValue(ref(database, `motm/matches/${matchId}/ballotState/votes`), (snapshot) => {
            setVotes((snapshot.val() as Record<string, number> | null) || {});
        }, () => setVotes({}));
        const unsubscribeResult = onValue(ref(database, `motm/matches/${matchId}/result`), (snapshot) => {
            setResult(snapshot.val() as MotmResult | null);
        }, () => setResult(null));
        return () => {
            unsubscribeBallot();
            unsubscribeVotes();
            unsubscribeResult();
        };
    }, [matchId, preview]);

    useEffect(() => {
        if (preview || !matchId) return;
        if (!user) {
            setUserVote(null);
            return;
        }
        let active = true;
        get(ref(database, `motm/matches/${matchId}/ballotState/users/${user.uid}`))
            .then((snapshot) => {
                if (active) setUserVote(snapshot.exists() ? String(snapshot.val()) : null);
            })
            .catch((error) => console.error('Man of the match vote lookup failed:', error));
        return () => {
            active = false;
        };
    }, [matchId, preview, user]);

    useEffect(() => {
        if (!ballot) return;
        let active = true;
        fetchSquad()
            .then((squad) => {
                if (active) setPhotoMaps(buildSquadPhotoMaps(squad));
            })
            .catch((error) => console.error('Man of the match squad photo load error:', error));
        return () => {
            active = false;
        };
    }, [ballot]);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    const candidates = useMemo(() => (Array.isArray(ballot?.candidates) ? ballot.candidates : []), [ballot]);
    const featured = useMemo(() => {
        const keys = Array.isArray(ballot?.featuredKeys) ? ballot.featuredKeys : [];
        return keys
            .map((key) => candidates.find((candidate) => candidate.key === key))
            .filter((candidate): candidate is MotmCandidate => Boolean(candidate));
    }, [ballot, candidates]);
    const others = useMemo(
        () => candidates.filter((candidate) => !featured.some((item) => item.key === candidate.key)),
        [candidates, featured]
    );

    if (!ballot || candidates.length === 0 || (!preview && authLoading)) return null;

    const isOpen = ballot.opensAt <= now && now < ballot.closesAt;
    const showResultsUntil = hideAfterMs && ballot.kickoffAt && hideAfterMs > ballot.kickoffAt ? hideAfterMs : null;
    if (!isOpen && !(ballot.closesAt <= now && showResultsUntil && now < showResultsUntil)) return null;

    const totalVotes = Object.values(votes).reduce((sum, count) => sum + (Number(count) || 0), 0);
    const hasVoted = Boolean(userVote);
    const showResults = hasVoted || !isOpen;
    const leaderKey = result?.winnerKey ? result.winnerKey : totalVotes > 0
        ? Object.entries(votes).sort(([, left], [, right]) => right - left)[0]?.[0]
        : null;
    const leader = leaderKey ? candidates.find((candidate) => candidate.key === leaderKey) : null;
    const percentage = (key: string) => (totalVotes ? Math.round(((votes[key] || 0) / totalVotes) * 100) : 0);
    const photoFor = (candidate: MotmCandidate) => findPlayerPhoto(candidate.name, photoMaps);
    const scoreLine = ballot.fenerbahceIsHome === false
        ? `${ballot.opponentName} ${ballot.score?.opponent ?? ''}-${ballot.score?.fenerbahce ?? ''} Fenerbahçe`
        : `Fenerbahçe ${ballot.score?.fenerbahce ?? ''}-${ballot.score?.opponent ?? ''} ${ballot.opponentName}`;

    const handleVote = async (candidate: MotmCandidate) => {
        if (preview) {
            setUserVote(candidate.key);
            setVotes((current) => ({ ...current, [candidate.key]: (current[candidate.key] || 0) + 1 }));
            return;
        }
        if (!isOpen || hasVoted || submitting || Date.now() < voteBlockedUntil.current) return;
        if (!user) {
            setAuthError(null);
            setShowSignIn(true);
            return;
        }
        setSubmitting(true);
        try {
            const result = await submitMotmVote(ballot.matchId, candidate.key, await user.getIdToken());
            setVotes(result.votes);
            setUserVote(result.userVote);
        } catch (voteError) {
            console.error('Man of the match vote failed:', voteError);
            alert(voteError instanceof Error ? voteError.message : 'Oy verilemedi. Lütfen tekrar deneyin.');
        } finally {
            setSubmitting(false);
        }
    };

    const recordedWinner = result?.winnerName
        ? `Maçın oyuncusu: ${localizePlayerName(result.winnerName)}${result.seasonCount ? ` · bu sezon ${result.seasonCount}. kez` : ''}`
        : null;
    const subtitle = !isOpen
        ? recordedWinner || (leader ? `Maçın oyuncusu: ${localizePlayerName(leader.name)}` : 'Oylama kapandı')
        : hasVoted ? 'Oyunuz kullanıldı' : !user && !preview ? 'Oy vermek için giriş yap' : 'Oyunu ver';

    const choiceButtonClass = (candidate: MotmCandidate) => {
        const isUserChoice = userVote === candidate.key;
        const isLeader = showResults && leaderKey === candidate.key;
        return isUserChoice
            ? 'border-green-400/40 bg-green-500/10'
            : isLeader
                ? 'border-yellow-400/40 bg-yellow-400/10'
                : 'border-white/10 bg-white/5';
    };

    return (
        <>
            {!preview && (
                <GoogleSignInModal
                    open={showSignIn}
                    title="Oy Kullan"
                    heading="Oy vermek için giriş yap"
                    description="Google hesabınla giriş yap ve maçın oyuncusunu seç."
                    icon={<Award className="h-8 w-8 text-yellow-400" />}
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
                                        voteBlockedUntil.current = Date.now() + 1000;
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
            )}

            <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-md" aria-label="Maçın oyuncusu oylaması">
                <button
                    type="button"
                    onClick={() => setIsExpanded((value) => !value)}
                    aria-expanded={isExpanded}
                    className="flex w-full items-center justify-between p-4 transition-colors hover:bg-white/5"
                >
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                            <Award className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 text-left">
                            <h3 className="text-base font-bold text-white">Maçın Oyuncusu</h3>
                            <p className="truncate text-xs text-slate-400">
                                {subtitle}
                                <span className="ml-2 text-slate-500">· Toplam: {totalVotes} oy</span>
                            </p>
                        </div>
                    </div>
                    <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                    </svg>
                </button>

                {isExpanded && (
                    <div className="space-y-3 border-t border-white/5 p-4">
                        {featured.length > 0 && (
                            <div className="grid grid-cols-2 gap-2">
                                {featured.map((candidate) => (
                                    <button
                                        key={candidate.key}
                                        type="button"
                                        onClick={() => void handleVote(candidate)}
                                        disabled={showResults || submitting}
                                        aria-label={`${localizePlayerName(candidate.name)} için oy ver`}
                                        className={`relative flex min-h-[124px] flex-col items-center gap-1.5 overflow-hidden rounded-xl border p-3 transition-all ${choiceButtonClass(candidate)} ${showResults ? 'cursor-default' : 'hover:border-yellow-400/40 hover:bg-yellow-400/10 active:scale-[0.98]'}`}
                                    >
                                        {showResults && (
                                            <span className="absolute inset-x-0 bottom-0 bg-yellow-400/15 transition-all duration-700" style={{ height: `${percentage(candidate.key)}%` }} aria-hidden="true" />
                                        )}
                                        {Number.isFinite(candidate.rating) && ballot.featuredBy === 'rating' && (
                                            <span className="absolute right-2 top-2 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-black text-yellow-300">{candidate.rating!.toFixed(1)}</span>
                                        )}
                                        <span className="relative h-12 w-12 overflow-hidden rounded-full border border-white/10 bg-slate-800">
                                            <PlayerImage
                                                src={photoFor(candidate)}
                                                alt={candidate.name}
                                                className="h-full w-full object-cover"
                                                fallback={<span className="flex h-full w-full items-center justify-center text-xs font-bold text-slate-400">{candidate.jersey}</span>}
                                            />
                                        </span>
                                        <span className="relative max-w-full truncate text-sm font-semibold text-white">
                                            {shortName(candidate.name)} {userVote === candidate.key && <span className="text-green-400">✓</span>}
                                        </span>
                                        <span className="relative"><ContributionIcons candidate={candidate} /></span>
                                        {showResults && (
                                            <span className="relative text-xs font-bold text-white/90">%{percentage(candidate.key)}</span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}

                        {others.length > 0 && (
                            <div>
                                {featured.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setShowOthers((value) => !value)}
                                        aria-expanded={showOthers}
                                        className="flex min-h-11 w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-slate-300 transition-colors hover:bg-white/10"
                                    >
                                        <span>Diğer oyuncular ({others.length})</span>
                                        <span aria-hidden="true" className={`transition-transform ${showOthers ? 'rotate-180' : ''}`}>⌄</span>
                                    </button>
                                )}
                                {(showOthers || featured.length === 0) && (
                                    <ul className={`space-y-1.5 ${featured.length > 0 ? 'mt-2' : ''}`}>
                                        {others.map((candidate) => (
                                            <li key={candidate.key}>
                                                <button
                                                    type="button"
                                                    onClick={() => void handleVote(candidate)}
                                                    disabled={showResults || submitting}
                                                    aria-label={`${localizePlayerName(candidate.name)} için oy ver`}
                                                    className={`relative flex min-h-11 w-full items-center gap-3 overflow-hidden rounded-xl border px-3 text-left transition-colors ${choiceButtonClass(candidate)} ${showResults ? 'cursor-default' : 'hover:border-yellow-400/40 hover:bg-yellow-400/10'}`}
                                                >
                                                    {showResults && (
                                                        <span className="absolute inset-y-0 left-0 bg-yellow-400/10" style={{ width: `${percentage(candidate.key)}%` }} aria-hidden="true" />
                                                    )}
                                                    <span className="relative w-6 text-center text-xs font-black text-slate-500">{candidate.jersey}</span>
                                                    <span className="relative min-w-0 flex-1 truncate text-sm text-white">
                                                        {localizePlayerName(candidate.name)} {userVote === candidate.key && <span className="text-green-400">✓</span>}
                                                    </span>
                                                    <span className="relative"><ContributionIcons candidate={candidate} /></span>
                                                    {showResults && <span className="relative w-10 text-right text-xs font-bold text-white/90">%{percentage(candidate.key)}</span>}
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        )}

                        <p className="text-[11px] text-slate-500">
                            {isOpen
                                ? `${scoreLine} · Kapanış: ${formatCloseTime(ballot.closesAt)}`
                                : `${scoreLine} · Oylama kapandı`}
                            {ballot.featuredBy === 'rating' && featured.length > 0 && ' · Öne çıkanlar SofaScore puanına göre'}
                        </p>
                    </div>
                )}
            </section>
        </>
    );
};

export default ManOfTheMatch;
