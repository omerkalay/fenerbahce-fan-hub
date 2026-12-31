import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onValue, ref } from 'firebase/database';
import { BarChart3, Image, Megaphone, Plus, SlidersHorizontal } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { useLinkParam } from '../utils/appLinks';
import { deleteAdminShare, type AdminFanPollResult, type AdminShareResult } from '../services/admin';
import { useDragScroll } from '../hooks/useDragScroll';
import useShareImage from '../hooks/useShareImage';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { formatShareAge, listActiveShares, loadSeenShares, persistSeenShares, SHARE_QUERY_PARAM } from '../utils/shares';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import { ShareSiteIcon } from './ShareLinkCard';
import PredictionBadgeIcon from './PredictionBadgeIcon';
import ShareViewer from './ShareViewer';
import type { ShareItem } from '../types';

// Only admins open these, so fans don't download them.
const FanPollComposer = lazy(() => import('./FanPollComposer'));
const ShareComposer = lazy(() => import('./ShareComposer'));
const NotificationComposer = lazy(() => import('./NotificationComposer'));

interface ShareStripProps {
    onOpenAdmin?: () => void;
    /** A round button of its own that everyone gets, also without shares. */
    report?: ReactNode;
}

/** What a share's ring shows: its small photo, the picture of its link, or an icon. */
const ShareRingContent = ({ item }: { item: ShareItem }) => {
    const { url } = useShareImage(!item.thumb && item.hasImage ? item.id : null);
    const picture = item.thumb || url;
    if (item.predictor) return <span className="share-ring-predictor"><PredictionBadgeIcon badgeId="leader" size={38} /></span>;
    if (!picture) return <span className="share-ring-site"><ShareSiteIcon site={item.link?.site || 'web'} className="h-6 w-6" /></span>;
    return (
        <>
            <img src={picture} alt="" />
            {item.link && <span className="share-ring-badge"><ShareSiteIcon site={item.link.site} className="h-3 w-3" /></span>}
        </>
    );
};

/**
 * Round 24-hour shares above the match card, after the admin's own buttons.
 * Only signed-in fans get them. Takes no space when empty.
 */
const ShareStrip = ({ onOpenAdmin, report }: ShareStripProps) => {
    const { user, isAdmin, loading: authLoading, signInWithGoogle } = useAuth();
    const uid = user?.uid;
    const [loaded, setLoaded] = useState<{ uid: string; value: unknown } | null>(null);
    /** Undefined until this fan's shares have been read. */
    const stored = loaded && loaded.uid === uid ? loaded.value : undefined;
    const [now, setNow] = useState(() => Date.now());
    const [seen, setSeen] = useState(loadSeenShares);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [requestedId, clearRequestedId] = useLinkParam(SHARE_QUERY_PARAM);
    const [composing, setComposing] = useState<'share' | 'poll' | 'notification' | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [authError, setAuthError] = useState<string | null>(null);
    const items = useMemo(() => listActiveShares(stored, now), [stored, now]);
    const rowRef = useRef<HTMLDivElement>(null);
    useDragScroll(rowRef, items.length > 0 || isAdmin || Boolean(report));

    useEffect(() => {
        if (!uid) return;
        return onValue(ref(database, 'shares/items'), (snapshot) => {
            setNow(Date.now());
            setLoaded({ uid, value: snapshot.val() });
        }, (loadError) => {
            console.error('Shares could not be loaded:', loadError);
            setLoaded(null);
        });
    }, [uid]);

    useEffect(() => {
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), 6000);
        return () => window.clearTimeout(timer);
    }, [notice]);

    const open = (shareId: string) => {
        setActiveId(shareId);
        setSeen((current) => {
            if (current.has(shareId)) return current;
            const next = new Set(current).add(shareId);
            persistSeenShares(next);
            return next;
        });
    };

    useEffect(() => {
        if (!requestedId || !uid || stored === undefined) return;
        clearRequestedId();
        if (items.some((item) => item.id === requestedId)) open(requestedId);
        else setNotice('Bu paylaşım artık yok.');
    }, [clearRequestedId, items, requestedId, stored, uid]);

    const handleShared = ({ notification }: AdminShareResult) => {
        setComposing(null);
        setNotice(notification
            ? notification.sent > 0
                ? `Paylaşıldı, ${notification.sent} cihaza bildirim gitti.`
                : 'Paylaşıldı ama bildirim hiçbir cihaza gitmedi.'
            : 'Paylaşıldı.');
    };

    const handlePollStarted = ({ notification }: AdminFanPollResult) => {
        setComposing(null);
        setNotice(notification
            ? notification.sent > 0
                ? `Anket başladı, ${notification.sent} cihaza bildirim gitti.`
                : 'Anket başladı ama bildirim hiçbir cihaza gitmedi.'
            : 'Anket başladı.');
    };

    const handleRemove = async (shareId: string) => {
        await deleteAdminShare(shareId);
        setActiveId(null);
        setNotice('Paylaşım kaldırıldı.');
    };

    // A share can expire or be removed while it is open.
    const activeItemExists = items.some((item) => item.id === activeId);

    // A tapped notification leads here; the share opens by itself after signing in.
    if (requestedId && !user && !authLoading) {
        return (
            <GoogleSignInModal
                open
                title="Paylaşım"
                heading="Görmek için giriş yap"
                description="Paylaşımları sadece giriş yapan taraftarlar görür. Google hesabınla giriş yapınca bu paylaşım açılır."
                icon={<Image className="h-8 w-8 text-yellow-400" />}
                authError={authError}
                onClose={() => {
                    clearRequestedId();
                    setAuthError(null);
                }}
            >
                <GoogleSignInButton
                    onClick={async () => {
                        setAuthError(null);
                        try {
                            await signInWithGoogle();
                        } catch (signInError) {
                            setAuthError(getSignInErrorMessage(signInError));
                        }
                    }}
                />
            </GoogleSignInModal>
        );
    }

    if (items.length === 0 && !isAdmin && !notice && !report) return null;

    return (
        <section className="share-strip" aria-label="Paylaşımlar">
            <div ref={rowRef} className="share-strip-row no-scrollbar">
                {isAdmin && (
                    <div className="share-admin">
                        <button type="button" className="share-bubble" onClick={() => setComposing('share')}>
                            <span className="share-ring is-add"><Plus className="h-6 w-6" aria-hidden="true" /></span>
                            <span className="share-bubble-label">Paylaş</span>
                        </button>
                        <button type="button" className="share-bubble" onClick={() => setComposing('poll')}>
                            <span className="share-ring is-add"><BarChart3 className="h-6 w-6" aria-hidden="true" /></span>
                            <span className="share-bubble-label">Anket</span>
                        </button>
                        <button type="button" className="share-bubble" onClick={() => setComposing('notification')}>
                            <span className="share-ring is-add"><Megaphone className="h-6 w-6" aria-hidden="true" /></span>
                            <span className="share-bubble-label">Bildirim</span>
                        </button>
                        {onOpenAdmin && (
                            <button type="button" className="share-bubble" onClick={onOpenAdmin}>
                                <span className="share-ring is-add"><SlidersHorizontal className="h-6 w-6" aria-hidden="true" /></span>
                                <span className="share-bubble-label">Yönetim</span>
                            </button>
                        )}
                    </div>
                )}
                {report}
                {items.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        className="share-bubble"
                        onClick={() => open(item.id)}
                        aria-label={`${item.predictor ? 'Haftanın tahmincisi' : 'Paylaşımı aç'}, ${formatShareAge(item.createdAt, now)}`}
                    >
                        <span className={`share-ring ${seen.has(item.id) ? 'is-seen' : ''}`}>
                            <ShareRingContent item={item} />
                        </span>
                        <span className="share-bubble-label">{formatShareAge(item.createdAt, now)}</span>
                    </button>
                ))}
            </div>
            {notice && <p role="status" className="share-strip-notice">{notice}</p>}
            {activeId && activeItemExists && (
                <ShareViewer
                    items={items}
                    activeId={activeId}
                    now={now}
                    isAdmin={isAdmin}
                    onChange={open}
                    onClose={() => setActiveId(null)}
                    onRemove={handleRemove}
                />
            )}
            <Suspense fallback={null}>
                {composing === 'share' && <ShareComposer onClose={() => setComposing(null)} onShared={handleShared} />}
                {composing === 'poll' && <FanPollComposer onClose={() => setComposing(null)} onStarted={handlePollStarted} />}
                {composing === 'notification' && (
                    <NotificationComposer
                        onClose={() => setComposing(null)}
                        onSent={(sentNotice) => {
                            setComposing(null);
                            setNotice(sentNotice);
                        }}
                    />
                )}
            </Suspense>
        </section>
    );
};

export default ShareStrip;
