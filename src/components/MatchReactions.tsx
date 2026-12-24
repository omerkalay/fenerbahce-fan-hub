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
    const buttonClass = 'min-h-11 rounded-xl border border-white/10 bg-white/5 transition-colors hover:bg-white/10 active:bg-yellow-400/15 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-400';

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
                <div className="flex items-center gap-3 p-4 pb-3">
                    <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                        <MessageCircle className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-base font-bold text-white">Maç Tepkileri</h3>
                        <p role="status" className={`truncate text-xs ${notice ? 'text-amber-300' : 'text-slate-400'}`}>{hint}</p>
                    </div>
                </div>

                {rows.length === 0 ? (
                    <p className="px-4 pb-4 text-sm text-slate-400">Henüz tepki yok. İlk tepkiyi sen gönder.</p>
                ) : (
                    <ul aria-label="Son tepkiler" tabIndex={0} className="custom-scrollbar h-44 overflow-y-auto overscroll-contain px-4 pb-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-yellow-400">
                        {rows.map((row) => (
                            <li key={row.id} className="flex min-h-9 items-center gap-2 border-b border-white/5 text-sm last:border-b-0">
                                <span className="max-w-[40%] shrink-0 truncate text-slate-400">{row.name}</span>
                                <span className={`min-w-0 flex-1 truncate ${row.isEmoji ? 'text-lg leading-normal' : 'font-semibold text-white'}`}>{row.text}</span>
                                {row.minute && <span className="shrink-0 text-xs tabular-nums text-slate-500">{row.minute}</span>}
                            </li>
                        ))}
                    </ul>
                )}

                <div className="space-y-2 border-t border-white/10 py-3">
                    <div className="grid grid-flow-col [scrollbar-width:none] [&::-webkit-scrollbar]:hidden grid-rows-2 justify-start gap-2 overflow-x-auto px-4">
                        {REACTION_PHRASES.map((option) => (
                            <button
                                key={option.key}
                                type="button"
                                disabled={isWaiting}
                                onClick={() => void send(option.key)}
                                className={`${buttonClass} whitespace-nowrap px-3 text-sm font-semibold text-slate-200`}
                            >
                                {option.text}
                            </button>
                        ))}
                    </div>
                    <div className="grid grid-cols-6 gap-2 px-4">
                        {REACTION_EMOJIS.map((option) => (
                            <button
                                key={option.key}
                                type="button"
                                disabled={isWaiting}
                                aria-label={option.label}
                                onClick={() => void send(option.key)}
                                className={`${buttonClass} whitespace-nowrap text-base tracking-tighter`}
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
