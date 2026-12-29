import CloseButton from './CloseButton';
import ShareCardButton from './ShareCardButton';
import ModalViewport from './ModalViewport';
import { useEffect, useRef, useEffectEvent } from 'react';
import LiveMatchScore from './LiveMatchScore';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import type { LiveMatchData } from '../types';

interface LiveMatchModalProps {
    visible: boolean;
    onClose: () => void;
    liveMatchData: LiveMatchData | null;
    useSquadPhotos?: boolean;
    errorMessage?: string | null;
    initialSection?: 'events' | 'stats' | 'lineups';
    /** Opens the picture of the match once it is over. */
    onShareCard?: () => void;
}

const LiveMatchModal: React.FC<LiveMatchModalProps> = ({ visible, onClose, liveMatchData, useSquadPhotos = true, errorMessage = null, initialSection = 'events', onShareCard }) => {
    const dialogRef = useRef<HTMLDivElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);

    // The parent re-renders with every live update; that must not move the focus again.
    const closeFromKeyboard = useEffectEvent(() => onClose());

    useEffect(() => {
        if (!visible) return;
        const previouslyFocused = document.activeElement as HTMLElement | null;
        closeButtonRef.current?.focus();

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeFromKeyboard();
                return;
            }

            if (event.key !== 'Tab' || !dialogRef.current) return;
            const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
            ));
            if (focusable.length === 0) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            previouslyFocused?.focus();
        };
    }, [visible]);

    useBodyScrollLock(visible);
    if (!visible) return null;

    return (
        <ModalViewport onClose={onClose} className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/80 sm:items-center sm:p-5" onMouseDown={onClose}>
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="live-match-dialog-title"
                className="live-match-dialog flex h-[96dvh] sm:h-[calc(100dvh-2.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-2xl"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <header className="live-match-dialog-header flex shrink-0 items-center justify-between bg-[var(--app-surface)] py-2 pl-4 pr-2">
                    <h2 id="live-match-dialog-title" className="truncate text-lg font-bold text-[var(--app-text)]">Maç Merkezi</h2>
                    <div className="flex items-center">
                        {liveMatchData?.matchState === 'post' && onShareCard && <ShareCardButton onClick={onShareCard} />}
                        <CloseButton ref={closeButtonRef} onClick={onClose} label="Canlı maç merkezini kapat" />
                    </div>
                </header>

                <div data-scroll-area className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
                    {errorMessage && (
                        <p role="status" className="mx-4 mt-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-amber-200">{errorMessage}</p>
                    )}
                    {liveMatchData ? (
                        <LiveMatchScore data={liveMatchData} useSquadPhotos={useSquadPhotos} initialSection={initialSection} />
                    ) : (
                        <div className="px-4 py-10 text-center text-sm text-slate-400">
                            Canlı maç verisi bulunamadı.
                        </div>
                    )}
                </div>
            </div>
        </ModalViewport>
    );
};

export default LiveMatchModal;
