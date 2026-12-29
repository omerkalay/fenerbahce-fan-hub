import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus, Link2, X } from 'lucide-react';
import { createAdminShare, previewAdminShareLink, type AdminShareLinkPreview, type AdminShareResult } from '../services/admin';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import { prepareShareImage } from '../utils/shareImage';
import { parseShareUrl } from '../utils/shares';
import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import ShareLinkCard from './ShareLinkCard';
import ShareTweet from './ShareTweet';

const CAPTION_MAX_LENGTH = 140;

interface ShareComposerProps {
    onClose: () => void;
    onShared: (result: AdminShareResult) => void;
}

const ShareComposer = ({ onClose, onShared }: ShareComposerProps) => {
    const [photo, setPhoto] = useState<{ image: string; thumb: string } | null>(null);
    const [linkText, setLinkText] = useState('');
    const [preview, setPreview] = useState<AdminShareLinkPreview | null>(null);
    const [previewing, setPreviewing] = useState(false);
    const [caption, setCaption] = useState('');
    const [notify, setNotify] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const linkUrl = photo ? null : parseShareUrl(linkText);

    useBodyScrollLock(true);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    useEffect(() => {
        setPreview(null);
        if (!linkUrl) {
            setPreviewing(false);
            return;
        }
        let active = true;
        setPreviewing(true);
        const timer = window.setTimeout(() => {
            previewAdminShareLink(linkUrl)
                .then(({ link }) => {
                    if (active) setPreview(link);
                })
                .catch((previewError) => {
                    if (active) setError(previewError instanceof Error ? previewError.message : 'Link açılamadı.');
                })
                .finally(() => {
                    if (active) setPreviewing(false);
                });
        }, 500);
        return () => {
            active = false;
            window.clearTimeout(timer);
        };
    }, [linkUrl]);

    const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setError(null);
        try {
            setPhoto(await prepareShareImage(file));
            setLinkText('');
        } catch (fileError) {
            setError(fileError instanceof Error ? fileError.message : 'Görsel hazırlanamadı.');
        }
    };

    const canSubmit = !submitting && (Boolean(photo) || Boolean(linkUrl && preview));

    const handleSubmit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        setError(null);
        try {
            const base = { caption: caption.trim(), notify };
            onShared(await createAdminShare(photo
                ? { ...base, kind: 'image', ...photo }
                : { ...base, kind: 'link', url: linkUrl! }));
        } catch (submitError) {
            setError(submitError instanceof Error ? submitError.message : 'Paylaşılamadı.');
            setSubmitting(false);
        }
    };

    // A stray tap or pull must not throw away what is already written; the X still closes.
    const hasDraft = Boolean(photo || linkText || caption.trim());

    return (
        <ModalViewport
            onClose={onClose}
            pullToClose={!hasDraft}
            className="settings-backdrop fixed inset-0 flex items-end justify-center z-[100] animate-fadeIn sm:items-center"
            onMouseDown={hasDraft ? undefined : onClose}
        >
            <div
                className="settings-dialog share-composer w-full max-w-md animate-slideUp"
                role="dialog"
                aria-modal="true"
                aria-labelledby="share-composer-title"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <div className="settings-header">
                    <h2 id="share-composer-title">Yeni paylaşım</h2>
                    <CloseButton onClick={onClose} label="Paylaşım ekranını kapat" className="-my-2 -mr-3" />
                </div>

                <div className="share-composer-body">
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(event) => void handleFile(event)} aria-label="Fotoğraf dosyası" />

                    {photo ? (
                        <div className="share-composer-photo">
                            <img src={photo.image} alt="Seçilen fotoğraf" />
                            <button type="button" onClick={() => setPhoto(null)}>Değiştir</button>
                        </div>
                    ) : (
                        <>
                            {!linkText && (
                                <button type="button" className="share-composer-pick" onClick={() => fileRef.current?.click()}>
                                    <ImagePlus className="h-7 w-7" aria-hidden="true" />
                                    <strong>Fotoğraf seç</strong>
                                    <small>Galeriden ya da kameradan</small>
                                </button>
                            )}
                            <label className="share-composer-link">
                                <Link2 className="h-5 w-5" aria-hidden="true" />
                                <input
                                    type="url"
                                    inputMode="url"
                                    value={linkText}
                                    onChange={(event) => {
                                        setError(null);
                                        setLinkText(event.target.value);
                                    }}
                                    placeholder="ya da link yapıştır: tweet, haber, video"
                                    aria-label="Link"
                                />
                                {linkText && (
                                    <button type="button" onClick={() => setLinkText('')} aria-label="Linki sil">
                                        <X className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                )}
                            </label>
                            {previewing && <p className="share-composer-hint" role="status">Önizleme hazırlanıyor...</p>}
                            {preview && (preview.site === 'x'
                            ? <ShareTweet link={preview} />
                            : <ShareLinkCard link={preview} imageUrl={preview.image} />)}
                        </>
                    )}

                    <label className="share-composer-caption">
                        <span>Not <small>isteğe bağlı</small></span>
                        <input
                            type="text"
                            value={caption}
                            maxLength={CAPTION_MAX_LENGTH}
                            onChange={(event) => setCaption(event.target.value)}
                            placeholder="Bir şeyler yaz"
                        />
                    </label>
                    {error && <p role="alert" className="share-composer-error">{error}</p>}
                </div>

                <label className={`notify-option ${notify ? 'is-selected' : ''}`}>
                    <input type="checkbox" className="notify-input" checked={notify} onChange={() => setNotify((value) => !value)} />
                    <span className="notify-check" aria-hidden="true">
                        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 10.5l4 4 8-8" />
                        </svg>
                    </span>
                    <span className="notify-copy">
                        <strong>Bildirim gönder</strong>
                        <small>Kapalıysa sadece ana ekranda görünür</small>
                    </span>
                </label>

                <button type="button" className="notify-button notify-button-primary w-full" disabled={!canSubmit} onClick={() => void handleSubmit()}>
                    {submitting ? 'Paylaşılıyor...' : '24 saatliğine paylaş'}
                </button>
            </div>
        </ModalViewport>
    );
};

export default ShareComposer;
