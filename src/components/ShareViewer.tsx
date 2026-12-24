import { useEffect, useRef, useState } from 'react';
import { get, onValue, ref } from 'firebase/database';
import { ExternalLink, Trash2, X } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { submitShareReaction } from '../services/api';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import useShareImage from '../hooks/useShareImage';
import { useSwipeDownToClose } from '../hooks/useSwipeDownToClose';
import { formatShareAge, formatShareTimeLeft, SHARE_OPEN_LABELS } from '../utils/shares';
import { getYouTubeVideo } from '../utils/youtube';
import ModalViewport from './ModalViewport';
import ShareLinkCard from './ShareLinkCard';
import SharePredictorCard from './SharePredictorCard';
import ShareTweet from './ShareTweet';
import ShareVideo from './ShareVideo';
import type { ShareItem, ShareReaction } from '../types';

const REACTIONS: Array<{ id: ShareReaction; emoji: string; label: string }> = [
    { id: 'laugh', emoji: '😂', label: 'Güldüm' },
    { id: 'fire', emoji: '🔥', label: 'Ateş' },
    { id: 'heart', emoji: '💛', label: 'Sevdim' }
];

interface ShareViewerProps {
    items: ShareItem[];
    activeId: string;
    now: number;
    isAdmin: boolean;
    onChange: (shareId: string) => void;
    onClose: () => void;
    onRemove: (shareId: string) => Promise<void>;
}

const ShareViewer = ({ items, activeId, now, isAdmin, onChange, onClose, onRemove }: ShareViewerProps) => {
    const { user } = useAuth();
    const [counts, setCounts] = useState<Partial<Record<ShareReaction, number>>>({});
    const [ownReaction, setOwnReaction] = useState<ShareReaction | null>(null);
    const [busy, setBusy] = useState(false);
    const [confirmingRemove, setConfirmingRemove] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const viewerRef = useRef<HTMLDivElement>(null);
    const index = Math.max(0, items.findIndex((item) => item.id === activeId));
    const item = items[index];
    const image = useShareImage(item?.hasImage ? item.id : null);
    const video = item?.link?.site === 'youtube' ? getYouTubeVideo(item.link.url) : null;

    useBodyScrollLock(true);
    useSwipeDownToClose(viewerRef, onClose);

    useEffect(() => {
        closeRef.current?.focus();
    }, []);

    useEffect(() => {
        setCounts({});
        setError(null);
        setConfirmingRemove(false);
        return onValue(ref(database, `shares/reactions/${activeId}/counts`), (snapshot) => {
            setCounts((snapshot.val() as Partial<Record<ShareReaction, number>> | null) || {});
        }, () => setCounts({}));
    }, [activeId]);

    useEffect(() => {
        setOwnReaction(null);
        if (!user) return;
        let active = true;
        get(ref(database, `shares/reactions/${activeId}/users/${user.uid}`))
            .then((snapshot) => {
                if (active) setOwnReaction((snapshot.val() as ShareReaction | null) || null);
            })
            .catch((lookupError) => console.error('Share reaction lookup failed:', lookupError));
        return () => {
            active = false;
        };
    }, [activeId, user]);

    const goTo = (step: number) => {
        const next = items[index + step];
        if (next) onChange(next.id);
        else if (step > 0) onClose();
    };

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
            if (event.key === 'ArrowRight') goTo(1);
            if (event.key === 'ArrowLeft') goTo(-1);
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    });

    if (!item) return null;

    const handleReaction = async (reaction: ShareReaction) => {
        if (busy || !user) return;
        setBusy(true);
        setError(null);
        try {
            const result = await submitShareReaction(
                item.id,
                ownReaction === reaction ? null : reaction,
                await user.getIdToken()
            );
            setOwnReaction(result.reaction);
            setCounts(result.counts);
        } catch (reactionError) {
            setError(reactionError instanceof Error ? reactionError.message : 'Tepki kaydedilemedi.');
        } finally {
            setBusy(false);
        }
    };

    const handleRemove = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await onRemove(item.id);
        } catch (removeError) {
            setError(removeError instanceof Error ? removeError.message : 'Paylaşım kaldırılamadı.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <ModalViewport className="share-viewer-backdrop fixed inset-0 flex items-stretch justify-center z-[100] animate-fadeIn">
            <div ref={viewerRef} className="share-viewer" role="dialog" aria-modal="true" aria-label="Paylaşım">
                <div className="share-viewer-top">
                    {items.length > 1 && (
                        <div className="share-viewer-steps" aria-hidden="true">
                            {items.map((entry, position) => (
                                <span key={entry.id} className={position <= index ? 'is-done' : ''} />
                            ))}
                        </div>
                    )}
                    <div className="share-viewer-bar">
                        <span className="share-viewer-logo">
                            <img src={`${import.meta.env.BASE_URL}pwa-192.png`} alt="" />
                        </span>
                        <span className="share-viewer-meta">
                            <strong>Fenerbahçe Hub</strong>
                            <small>
                                {formatShareAge(item.createdAt, now)}
                                {isAdmin && ` · ${formatShareTimeLeft(item.expiresAt, now)}`}
                            </small>
                        </span>
                        <button ref={closeRef} type="button" className="share-viewer-close" onClick={onClose} aria-label="Paylaşımı kapat">
                            <X className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </div>
                </div>

                <div className="share-viewer-stage">
                    {item.kind === 'predictor' && item.predictor
                        ? <SharePredictorCard predictor={item.predictor} />
                        : item.kind === 'link' && item.link
                            ? item.link.site === 'x'
                                ? <ShareTweet link={item.link} />
                                : video
                                    ? <ShareVideo key={item.id} link={item.link} video={video} imageUrl={image.url} />
                                    : <ShareLinkCard link={item.link} imageUrl={image.url} />
                            : image.url
                                ? <img key={item.id} src={image.url} alt={item.caption || 'Paylaşılan fotoğraf'} className="share-viewer-image" />
                                : image.failed && <p className="share-viewer-error">Fotoğraf yüklenemedi.</p>}
                    {items.length > 1 && (
                        <>
                            <button type="button" className="share-viewer-side is-left" onClick={() => goTo(-1)} disabled={index === 0} aria-label="Önceki paylaşım" />
                            <button type="button" className="share-viewer-side is-right" onClick={() => goTo(1)} aria-label="Sonraki paylaşım" />
                        </>
                    )}
                </div>

                <div className="share-viewer-bottom">
                    {item.caption && <p className="share-viewer-caption">{item.caption}</p>}
                    {error && <p role="alert" className="share-viewer-error">{error}</p>}
                    <div className="share-viewer-actions">
                        {REACTIONS.map(({ id, emoji, label }) => (
                            <button
                                key={id}
                                type="button"
                                className={`share-reaction ${ownReaction === id ? 'is-selected' : ''}`}
                                aria-pressed={ownReaction === id}
                                aria-label={label}
                                onClick={() => void handleReaction(id)}
                                disabled={busy}
                            >
                                <span aria-hidden="true">{emoji}</span>
                                {(counts[id] || 0) > 0 && <strong>{counts[id]}</strong>}
                            </button>
                        ))}
                        {item.link && (
                            <a className="share-viewer-open" href={item.link.url} target="_blank" rel="noopener noreferrer">
                                {SHARE_OPEN_LABELS[item.link.site]}
                                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                            </a>
                        )}
                    </div>
                    {isAdmin && (
                        <div className="share-viewer-admin">
                            {confirmingRemove ? (
                                <>
                                    <span role="alert">Paylaşım silinsin mi?</span>
                                    <button type="button" onClick={() => setConfirmingRemove(false)} disabled={busy}>Vazgeç</button>
                                    <button type="button" className="is-danger" onClick={() => void handleRemove()} disabled={busy}>
                                        {busy ? 'Siliniyor...' : 'Evet, sil'}
                                    </button>
                                </>
                            ) : (
                                <button type="button" onClick={() => setConfirmingRemove(true)}>
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    Paylaşımı kaldır
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </ModalViewport>
    );
};

export default ShareViewer;
