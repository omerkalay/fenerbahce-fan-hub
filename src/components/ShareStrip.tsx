import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { BarChart3, Megaphone, Plus, SlidersHorizontal } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { useLinkParam } from '../utils/appLinks';
import { deleteAdminShare, type AdminFanPollResult, type AdminShareResult } from '../services/admin';
import { getShareImageUrl } from '../services/api';
import { formatShareAge, listActiveShares, loadSeenShares, persistSeenShares, SHARE_QUERY_PARAM } from '../utils/shares';
import FanPollComposer from './FanPollComposer';
import ShareComposer from './ShareComposer';
import { ShareSiteIcon } from './ShareLinkCard';
import PredictionBadgeIcon from './PredictionBadgeIcon';
import ShareViewer from './ShareViewer';

// Only admins open this, so fans don't download it.
const NotificationComposer = lazy(() => import('./NotificationComposer'));

interface ShareStripProps {
    onOpenAdmin?: () => void;
}

/** Round 24-hour shares above the match card, after the admin's own buttons. Takes no space when empty. */
const ShareStrip = ({ onOpenAdmin }: ShareStripProps) => {
    const { isAdmin } = useAuth();
    const [stored, setStored] = useState<unknown>(null);
    const [now, setNow] = useState(() => Date.now());
    const [seen, setSeen] = useState(loadSeenShares);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [requestedId, clearRequestedId] = useLinkParam(SHARE_QUERY_PARAM);
    const [composing, setComposing] = useState<'share' | 'poll' | 'notification' | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const items = useMemo(() => listActiveShares(stored, now), [stored, now]);

    useEffect(() => onValue(ref(database, 'shares/items'), (snapshot) => {
        setNow(Date.now());
        setStored(snapshot.val());
    }, (loadError) => {
        console.error('Shares could not be loaded:', loadError);
        setStored(null);
    }), []);

    useEffect(() => {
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
        if (!requestedId || !items.some((item) => item.id === requestedId)) return;
        clearRequestedId();
        open(requestedId);
    }, [clearRequestedId, items, requestedId]);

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

    if (items.length === 0 && !isAdmin) return null;

    return (
        <section className="share-strip" aria-label="Paylaşımlar">
            <div className="share-strip-row no-scrollbar">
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
                {items.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        className="share-bubble"
                        onClick={() => open(item.id)}
                        aria-label={`${item.predictor ? 'Haftanın tahmincisi' : 'Paylaşımı aç'}, ${formatShareAge(item.createdAt, now)}`}
                    >
                        <span className={`share-ring ${seen.has(item.id) ? 'is-seen' : ''}`}>
                            {item.predictor
                                ? <span className="share-ring-predictor"><PredictionBadgeIcon badgeId="leader" size={38} /></span>
                                : item.thumb || item.hasImage
                                ? <img src={item.thumb || getShareImageUrl(item.id)} alt="" />
                                : <span className="share-ring-site"><ShareSiteIcon site={item.link?.site || 'web'} className="h-6 w-6" /></span>}
                            {item.link && (item.thumb || item.hasImage) && (
                                <span className="share-ring-badge"><ShareSiteIcon site={item.link.site} className="h-3 w-3" /></span>
                            )}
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
            {composing === 'share' && <ShareComposer onClose={() => setComposing(null)} onShared={handleShared} />}
            {composing === 'poll' && <FanPollComposer onClose={() => setComposing(null)} onStarted={handlePollStarted} />}
            {composing === 'notification' && (
                <Suspense fallback={null}>
                    <NotificationComposer
                        onClose={() => setComposing(null)}
                        onSent={(sentNotice) => {
                            setComposing(null);
                            setNotice(sentNotice);
                        }}
                    />
                </Suspense>
            )}
        </section>
    );
};

export default ShareStrip;
