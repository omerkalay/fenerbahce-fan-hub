import { useEffect, useMemo, useState } from 'react';
import { limitToLast, onValue, orderByKey, query, ref } from 'firebase/database';
import { MessageCircle } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { submitMatchReaction } from '../services/api';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { areReactionsOpen, listReactionRows, REACTION_EMOJIS, REACTION_PHRASES } from '../utils/matchReactions';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import type { LiveMatchData, LiveMatchState, MatchData, MatchReactionItem } from '../types';

export interface MatchReactionsPreview {
    items: MatchReactionItem[];
}

interface MatchReactionsProps {
    matchData: MatchData;
    liveMatchState: LiveMatchState;
    liveMatchData: LiveMatchData | null;
    preview?: MatchReactionsPreview;
}

const STREAM_LIMIT = 30;
const PREVIEW_COOLDOWN_MS = 3000;

/** Live stream of preset reactions. Takes no space outside the match window. */
const MatchReactions = ({ matchData, liveMatchState, liveMatchData, preview }: MatchReactionsProps) => {
    const { user, signInWithGoogle } = useAuth();
    const matchId = String(matchData.id);
    const [stored, setStored] = useState<unknown>(() => (preview ? { ...preview.items } : null));
    const [now, setNow] = useState(() => Date.now());
    const [sending, setSending] = useState(false);
    const [cooldownMs, setCooldownMs] = useState(0);
    const [lastSent, setLastSent] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [showSignIn, setShowSignIn] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const isOpen = areReactionsOpen(matchData, liveMatchState, liveMatchData, now);
    const isPreview = Boolean(preview);
    const rows = useMemo(() => listReactionRows(stored), [stored]);

    useEffect(() => {
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, [liveMatchState]);

    useEffect(() => {
        if (isPreview || !isOpen) return;
        const stream = query(ref(database, `matchReactions/${matchId}/items`), orderByKey(), limitToLast(STREAM_LIMIT));
        return onValue(stream, (snapshot) => setStored(snapshot.val()), (loadError) => {
            console.error('Match reactions could not be loaded:', loadError);
        });
    }, [isOpen, isPreview, matchId]);

    useEffect(() => {
        if (cooldownMs <= 0) return;
        const timer = window.setTimeout(() => setCooldownMs(0), cooldownMs);
        return () => window.clearTimeout(timer);
    }, [cooldownMs]);

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), 5000);
        return () => window.clearTimeout(timer);
    }, [notice]);

    if (!isOpen) return null;

    const send = async (reaction: string) => {
        if (sending || cooldownMs > 0) return;
        if (preview) {
            setLastSent(reaction);
            const item = { reaction, name: 'Sen', at: Date.now(), minute: liveMatchData?.displayClock };
            setStored((current: unknown) => ({ ...(current as object), [`own-${item.at}`]: item }));
            setCooldownMs(PREVIEW_COOLDOWN_MS);
            return;
        }
        if (!user) {
            setAuthError(null);
            setShowSignIn(true);
            return;
        }
        setNotice(null);
        setLastSent(reaction);
        setSending(true);
        try {
            setCooldownMs(await submitMatchReaction(matchId, reaction, await user.getIdToken()));
        } catch (sendError) {
            setNotice(sendError instanceof Error ? sendError.message : 'Tepki gönderilemedi.');
        } finally {
            setSending(false);
        }
    };

    const isWaiting = sending || cooldownMs > 0;
    const hint = notice
        ?? (cooldownMs > 0 ? 'Gönderildi, birazdan yenisini atabilirsin'
            : user || preview ? 'Bir tepki seç, herkes görsün' : 'Tepki göndermek için giriş yap');
    // The one just sent stays lit while the others wait.
    const stateClass = (key: string) => (isWaiting && key !== lastSent ? 'opacity-40' : '');
    const focusClass = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70';

    return (
        <>
            <GoogleSignInModal
                open={showSignIn}
                title="Maç Tepkileri"
                heading="Tepki göndermek için giriş yap"
                description="Google hesabınla giriş yap, tepkin adının ilk kısmıyla görünsün."
                icon={<MessageCircle className="h-8 w-8 text-yellow-400" />}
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

            <section className="glass-panel overflow-hidden rounded-2xl" aria-label="Maç tepkileri">
                <h3 className="px-4 pb-1 pt-4 text-base font-bold text-white">Maç Tepkileri</h3>

                {rows.length === 0 ? (
                    <p className="px-4 pb-4 pt-1 text-sm text-slate-400">Henüz tepki yok. İlk tepkiyi sen gönder.</p>
                ) : (
                    <ul aria-label="Son tepkiler" tabIndex={0} className={`custom-scrollbar max-h-60 overflow-y-auto overscroll-contain focus-visible:-outline-offset-2 ${focusClass}`}>
                        {rows.map((row) => (
                            <li key={row.id} className="flex gap-3 px-4 py-2">
                                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-bold text-slate-200">
                                    {row.name.charAt(0)}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="flex gap-1.5 text-[13px] leading-4 text-slate-400">
                                        <span className="truncate font-semibold text-slate-200">{row.name}</span>
                                        {row.minute && <span className="shrink-0 tabular-nums">· {row.minute}</span>}
                                    </p>
                                    <p className={row.isEmoji ? 'text-xl leading-7' : 'text-[15px] leading-6 text-white'}>{row.text}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}

                <div className="border-t border-white/10 px-4 pb-4 pt-3">
                    <p role="status" className={`mb-3 text-xs ${notice ? 'text-amber-300' : 'text-slate-400'}`}>{hint}</p>
                    <div className="flex flex-wrap gap-2">
                        {REACTION_PHRASES.map((option) => (
                            <button
                                key={option.key}
                                type="button"
                                disabled={isWaiting}
                                onClick={() => void send(option.key)}
                                className={`min-h-10 grow whitespace-nowrap rounded-full bg-white/[0.08] px-3 text-[13px] font-semibold text-white transition hover:bg-white/15 active:scale-[0.97] ${stateClass(option.key)} ${focusClass}`}
                            >
                                {option.text}
                            </button>
                        ))}
                    </div>
                    <div className="mt-2 grid grid-cols-6">
                        {REACTION_EMOJIS.map((option) => (
                            <button
                                key={option.key}
                                type="button"
                                disabled={isWaiting}
                                aria-label={option.label}
                                onClick={() => void send(option.key)}
                                className={`min-h-11 whitespace-nowrap rounded-full text-lg tracking-tighter transition hover:bg-white/10 active:scale-90 ${stateClass(option.key)} ${focusClass}`}
                            >
                                {option.text}
                            </button>
                        ))}
                    </div>
                </div>
            </section>
        </>
    );
};

export default MatchReactions;
