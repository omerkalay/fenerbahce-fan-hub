import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import { useEffect, useRef, useEffectEvent } from 'react';
import LiveMatchScore from './LiveMatchScore';
import type { LiveMatchData } from '../types';

interface LiveMatchModalProps {
    visible: boolean;
    onClose: () => void;
    liveMatchData: LiveMatchData | null;
    useSquadPhotos?: boolean;
    errorMessage?: string | null;
    initialSection?: 'events' | 'stats' | 'lineups';
}

const LiveMatchModal: React.FC<LiveMatchModalProps> = ({ visible, onClose, liveMatchData, useSquadPhotos = true, errorMessage = null, initialSection = 'events' }) => {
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

    if (!visible) return null;

    return (
        <ModalViewport className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/80 sm:items-center sm:p-5" onMouseDown={onClose}>
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="live-match-dialog-title"
                className="live-match-dialog flex h-[96dvh] sm:h-[calc(100dvh-2.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-2xl sm:rounded-3xl"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <header className="live-match-dialog-header flex shrink-0 items-center justify-between bg-[var(--app-surface)] py-2 pl-4 pr-2">
                    <h2 id="live-match-dialog-title" className="truncate text-lg font-bold text-[var(--app-text)]">Maç Merkezi</h2>
                    <CloseButton ref={closeButtonRef} onClick={onClose} label="Canlı maç merkezini kapat" />
                </header>

                <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
                    {errorMessage && (
                        <p role="status" className="mx-4 mt-3 rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{errorMessage}</p>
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
