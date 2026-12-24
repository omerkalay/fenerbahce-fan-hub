import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { useAuth } from '../contexts/authContextDef';
import useMatchReactionStream from '../hooks/useMatchReactionStream';
import { submitMatchReaction } from '../services/api';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { areReactionsOpen, REACTION_EMOJIS, REACTION_PHRASES } from '../utils/matchReactions';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import MatchReactionRow from './MatchReactionRow';
import MatchReactionsSheet from './MatchReactionsSheet';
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

const CARD_ROWS = 4;
const PREVIEW_COOLDOWN_MS = 3000;

/** Two triangles pointing at opposite corners. */
const ExpandIcon = () => (
    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
        <path d="M7.5 2H14v6.5zM2 7.5V14h6.5z" />
    </svg>
);

/** Live stream of preset reactions. Takes no space outside the match window. */
const MatchReactions = ({ matchData, liveMatchState, liveMatchData, preview }: MatchReactionsProps) => {
    const { user, signInWithGoogle } = useAuth();
    const matchId = String(matchData.id);
    const [now, setNow] = useState(() => Date.now());
    const [sending, setSending] = useState(false);
    const [cooldownMs, setCooldownMs] = useState(0);
    const [lastSent, setLastSent] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [showAll, setShowAll] = useState(false);
    const [showSignIn, setShowSignIn] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const isOpen = areReactionsOpen(matchData, liveMatchState, liveMatchData, now);
    const { rows, hasOlder, isLoadingOlder, olderFailed, loadOlder, addPreviewItem } = useMatchReactionStream(matchId, isOpen, preview?.items);

    useEffect(() => {
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, [liveMatchState]);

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
            addPreviewItem({ reaction, name: 'Sen', at: Date.now(), minute: liveMatchData?.displayClock });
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

            {showAll && (
                <MatchReactionsSheet
                    rows={rows}
                    hasOlder={hasOlder}
                    isLoadingOlder={isLoadingOlder}
                    olderFailed={olderFailed}
                    onLoadOlder={loadOlder}
                    onClose={() => setShowAll(false)}
                />
            )}

            <section className="glass-panel overflow-hidden rounded-2xl" aria-label="Maç tepkileri">
                <div className="flex min-h-11 items-center justify-between gap-3 px-4 pt-2">
                    <h3 className="text-base font-bold text-white">Maç Tepkileri</h3>
                    {rows.length > CARD_ROWS && (
                        <button
                            type="button"
                            onClick={() => setShowAll(true)}
                            aria-label="Tüm tepkileri aç"
                            title="Tüm tepkileri aç"
                            className={`-mr-3 flex h-11 w-11 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-white active:text-white ${focusClass}`}
                        >
                            <ExpandIcon />
                        </button>
                    )}
                </div>

                {rows.length === 0 ? (
                    <p className="px-4 pb-4 pt-1 text-sm text-slate-400">Henüz tepki yok. İlk tepkiyi sen gönder.</p>
                ) : (
                    <ul aria-label="Son tepkiler" className="pb-2">
                        {rows.slice(0, CARD_ROWS).map((row) => <MatchReactionRow key={row.id} row={row} />)}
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
