import { useEffect, useRef, useState } from 'react';
import { get, onValue, ref } from 'firebase/database';
import { BarChart3, ChevronDown } from 'lucide-react';
import { auth, database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { deleteAdminFanPoll } from '../services/admin';
import { submitFanPollVote } from '../services/api';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { hasPollVoteOnDevice, readOwnPollVote, saveOwnPollVote } from '../utils/ownPollVotes';
import { formatPollTimeLeft } from '../utils/fanPolls';
import type { FanPoll } from '../types';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import PollOption from './PollOption';
import { errorText } from '../utils/errorText';

/** An answer can arrive after the fan signed out; it must leave nothing behind on the phone. */
const isStillSignedIn = (uid: string): boolean => auth.currentUser?.uid === uid;

interface FanPollCardProps {
    poll: FanPoll;
    now: number;
    scrollIntoView: boolean;
}

const FanPollCard = ({ poll, now, scrollIntoView }: FanPollCardProps) => {
    const { user, isAdmin, loading: authLoading, signInWithGoogle } = useAuth();
    const uid = user?.uid;
    const [votes, setVotes] = useState<Record<string, number>>({});
    const [userVote, setUserVote] = useState<string | null>(null);
    /** Until the account is known, only whether someone voted here decides how tall the card is. */
    const [hasVoteOnDevice] = useState(() => hasPollVoteOnDevice(poll.id));
    /** The fan's own choice; until then the card is open only while a vote is wanted. */
    const [expanded, setExpanded] = useState<boolean | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [showSignIn, setShowSignIn] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const [confirmingRemoval, setConfirmingRemoval] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const sectionRef = useRef<HTMLElement>(null);

    useEffect(() => onValue(ref(database, `fanPolls/ballots/${poll.id}/votes`), (snapshot) => {
        setVotes((snapshot.val() as Record<string, number> | null) || {});
    }, (loadError) => {
        console.error('Fan poll votes could not be loaded:', loadError);
    }), [poll.id]);

    useEffect(() => {
        if (authLoading) return;
        setUserVote(uid ? readOwnPollVote(poll.id, uid) : null);
        if (!uid) return;
        let active = true;
        get(ref(database, `fanPolls/ballots/${poll.id}/users/${uid}`))
            .then((snapshot) => {
                if (!active || !snapshot.val() || !isStillSignedIn(uid)) return;
                setUserVote(String(snapshot.val()));
                saveOwnPollVote(poll.id, uid, String(snapshot.val()));
            })
            .catch((loadError) => console.error('Own fan poll vote could not be loaded:', loadError));
        return () => {
            active = false;
        };
    }, [authLoading, poll.id, uid]);

    useEffect(() => {
        if (!scrollIntoView) return;
        setExpanded(true);
        sectionRef.current?.scrollIntoView?.({ block: 'center' });
    }, [scrollIntoView]);

    const isClosed = poll.closesAt <= now;
    const showResults = isClosed || Boolean(userVote) || (authLoading && hasVoteOnDevice);
    const isExpanded = expanded ?? !showResults;
    const totalVotes = poll.options.reduce((total, { key }) => total + (Number(votes[key]) || 0), 0);
    const topVotes = Math.max(0, ...poll.options.map(({ key }) => Number(votes[key]) || 0));

    const handleVote = async (option: string) => {
        if (showResults || submitting || authLoading) return;
        if (!user) {
            setAuthError(null);
            setShowSignIn(true);
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            const result = await submitFanPollVote(poll.id, option, await user.getIdToken());
            setExpanded(true);
            setVotes(result.votes);
            if (!isStillSignedIn(user.uid)) return;
            setUserVote(result.userVote);
            saveOwnPollVote(poll.id, user.uid, result.userVote);
        } catch (voteError) {
            setError(errorText(voteError, 'Oy kaydedilemedi.'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleRemove = async () => {
        setSubmitting(true);
        setError(null);
        try {
            await deleteAdminFanPoll(poll.id);
        } catch (removeError) {
            setError(errorText(removeError, 'Anket kaldırılamadı.'));
            setSubmitting(false);
        }
    };

    return (
        <section ref={sectionRef} className="page-section" aria-label={`Anket: ${poll.question}`}>
            <GoogleSignInModal
                open={showSignIn}
                title="Oy Kullan"
                heading="Oy vermek için giriş yap"
                description="Google hesabınla giriş yap, sonra seçeneğine dokun."
                icon={<BarChart3 className="h-8 w-8 text-yellow-400" />}
                authError={authError}
                onClose={() => setShowSignIn(false)}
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

            <button
                type="button"
                onClick={() => setExpanded(!isExpanded)}
                aria-expanded={isExpanded}
                className="flex w-full items-center justify-between gap-3"
            >
                <span className="flex min-w-0 items-center gap-3">
                    <span className="rounded-full bg-white/10 p-2 text-yellow-400">
                        <BarChart3 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 text-left">
                        <span className="block break-words text-base font-bold text-white">{poll.question}</span>
                        <span className="block text-xs text-slate-400">
                            {formatPollTimeLeft(poll.closesAt, now)}
                            <span className="text-slate-400"> · Toplam: {totalVotes} oy</span>
                        </span>
                    </span>
                </span>
                <ChevronDown className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>

            {isExpanded && (
                <div className="pt-2">
                    {poll.options.map(({ key, label }) => {
                        const count = Number(votes[key]) || 0;
                        return (
                            <PollOption
                                key={key}
                                label={label}
                                percentage={showResults && totalVotes ? Math.round((count / totalVotes) * 100) : 0}
                                onClick={() => void handleVote(key)}
                                disabled={showResults || submitting}
                                showResult={showResults}
                                isWinner={showResults && count > 0 && count === topVotes}
                                isUserChoice={userVote === key}
                            />
                        );
                    })}
                    {error && <p role="alert" className="text-xs text-amber-300">{error}</p>}
                    {isAdmin && (
                        <div className="flex min-h-11 items-center justify-end gap-4 text-xs font-semibold text-slate-400">
                            {confirmingRemoval ? (
                                <>
                                    <span className="mr-auto text-slate-300">Anket ve oylar silinsin mi?</span>
                                    <button type="button" className="min-h-11 px-1" disabled={submitting} onClick={() => setConfirmingRemoval(false)}>Vazgeç</button>
                                    <button type="button" className="min-h-11 px-1 text-red-300" disabled={submitting} onClick={() => void handleRemove()}>Evet, sil</button>
                                </>
                            ) : (
                                <button type="button" className="min-h-11 px-1" onClick={() => setConfirmingRemoval(true)}>Anketi kaldır</button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
};

export default FanPollCard;
