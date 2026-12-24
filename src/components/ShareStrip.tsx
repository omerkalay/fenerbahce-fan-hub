import { useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { Plus } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { deleteAdminShare, type AdminShareResult } from '../services/admin';
import { getShareImageUrl } from '../services/api';
import { formatShareAge, listActiveShares, loadSeenShares, persistSeenShares, SHARE_QUERY_PARAM } from '../utils/shares';
import ShareComposer from './ShareComposer';
import { ShareSiteIcon } from './ShareLinkCard';
import PredictionBadgeIcon from './PredictionBadgeIcon';
import ShareViewer from './ShareViewer';

/** Takes the share id a push notification carries, then cleans the address bar. */
const takeRequestedShareId = (): string | null => {
    const url = new URL(window.location.href);
    const shareId = url.searchParams.get(SHARE_QUERY_PARAM);
    if (shareId) {
        url.searchParams.delete(SHARE_QUERY_PARAM);
        window.history.replaceState(window.history.state, '', url);
    }
    return shareId;
};

/** Round 24-hour shares above the match card. Takes no space when there are none. */
const ShareStrip = () => {
    const { isAdmin } = useAuth();
    const [stored, setStored] = useState<unknown>(null);
    const [now, setNow] = useState(() => Date.now());
    const [seen, setSeen] = useState(loadSeenShares);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [requestedId, setRequestedId] = useState<string | null>(null);
    const [composing, setComposing] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const items = useMemo(() => listActiveShares(stored, now), [stored, now]);

    useEffect(() => {
        const shareId = takeRequestedShareId();
        if (shareId) setRequestedId(shareId);
    }, []);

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
        setRequestedId(null);
        open(requestedId);
    }, [items, requestedId]);

    const handleShared = ({ notification }: AdminShareResult) => {
        setComposing(false);
        setNotice(notification
            ? notification.sent > 0
                ? `Paylaşıldı, ${notification.sent} cihaza bildirim gitti.`
                : 'Paylaşıldı ama bildirim hiçbir cihaza gitmedi.'
            : 'Paylaşıldı.');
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
                    <button type="button" className="share-bubble" onClick={() => setComposing(true)}>
                        <span className="share-ring is-add"><Plus className="h-6 w-6" aria-hidden="true" /></span>
                        <span className="share-bubble-label">Paylaş</span>
                    </button>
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
            {composing && <ShareComposer onClose={() => setComposing(false)} onShared={handleShared} />}
        </section>
    );
};

export default ShareStrip;
