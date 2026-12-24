import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import type { MatchReactionRow as Row } from '../utils/matchReactions';
import MatchReactionRow from './MatchReactionRow';
import ModalViewport from './ModalViewport';

interface MatchReactionsSheetProps {
    rows: Row[];
    hasOlder: boolean;
    isLoadingOlder: boolean;
    olderFailed: boolean;
    onLoadOlder: () => Promise<void>;
    onClose: () => void;
}

const LOAD_AHEAD_PX = 300;

/** Every reaction of the match, newest first, opened from the bottom of the screen. */
const MatchReactionsSheet = ({ rows, hasOlder, isLoadingOlder, olderFailed, onLoadOlder, onClose }: MatchReactionsSheetProps) => {
    const sheetRef = useRef<HTMLDivElement>(null);
    useBodyScrollLock(true);

    useEffect(() => {
        const previouslyFocused = document.activeElement as HTMLElement | null;
        sheetRef.current?.focus({ preventScroll: true });
        return () => previouslyFocused?.focus({ preventScroll: true });
    }, []);

    return (
        <ModalViewport className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 animate-fadeIn sm:items-center" onClick={onClose}>
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="match-reactions-title"
                tabIndex={-1}
                className="flex h-[80dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/10 bg-[var(--app-surface)] shadow-2xl outline-none animate-slideUp"
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                    if (event.key === 'Escape') onClose();
                }}
            >
                <header className="flex shrink-0 items-center justify-between border-b border-white/10 py-2 pl-4 pr-2">
                    <h2 id="match-reactions-title" className="text-base font-bold text-white">Tüm Tepkiler</h2>
                    <button type="button" onClick={onClose} aria-label="Tepkileri kapat" className="flex h-11 w-11 items-center justify-center rounded-full text-slate-300 hover:bg-white/10">
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </header>
                <div
                    className="custom-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain py-2"
                    onScroll={({ currentTarget: list }) => {
                        const left = list.scrollHeight - list.scrollTop - list.clientHeight;
                        if (hasOlder && !olderFailed && left < LOAD_AHEAD_PX) void onLoadOlder();
                    }}
                >
                    <ul aria-label="Tüm tepkiler">
                        {rows.map((row) => <MatchReactionRow key={row.id} row={row} />)}
                    </ul>
                    {hasOlder ? (
                        <button
                            type="button"
                            disabled={isLoadingOlder}
                            onClick={() => void onLoadOlder()}
                            className="min-h-11 w-full px-4 text-sm font-semibold text-slate-300 hover:text-white"
                        >
                            {isLoadingOlder ? 'Yükleniyor...' : olderFailed ? 'Yüklenemedi, tekrar dene' : 'Daha eskileri göster'}
                        </button>
                    ) : (
                        <p className="px-4 py-3 text-center text-xs text-slate-500">Maçın ilk tepkisine geldin</p>
                    )}
                </div>
            </div>
        </ModalViewport>
    );
};

export default MatchReactionsSheet;
