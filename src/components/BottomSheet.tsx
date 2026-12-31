import { useEffect, useRef, type ReactNode } from 'react';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import { PLAYER_PICKER_LAYER } from './modalLayers';

interface BottomSheetProps {
    title: string;
    subtitle?: string;
    /** Shown under the title and subtitle. */
    note?: ReactNode;
    /** Shown before the title. */
    icon?: ReactNode;
    onClose: () => void;
    /** Higher than the default when it opens from inside another sheet. */
    layer?: string;
    /** Something is typed in: a stray tap outside or a pull must not throw it away. */
    hasDraft?: boolean;
    children: ReactNode;
}

/** A panel that opens from the bottom over any screen. */
const BottomSheet = ({ title, subtitle, note, icon, onClose, layer = PLAYER_PICKER_LAYER, hasDraft = false, children }: BottomSheetProps) => {
    const sheetRef = useRef<HTMLDivElement>(null);
    useBodyScrollLock(true);

    useEffect(() => {
        const previouslyFocused = document.activeElement as HTMLElement | null;
        sheetRef.current?.focus({ preventScroll: true });
        return () => {
            previouslyFocused?.focus({ preventScroll: true });
        };
    }, []);

    return (
        <ModalViewport
            onClose={onClose}
            pullToClose={!hasDraft}
            className={`fixed inset-0 ${layer} flex items-end justify-center bg-black/50 animate-fadeIn sm:items-center`}
            onClick={hasDraft ? undefined : onClose}
        >
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-label={title}
                tabIndex={-1}
                className="flex !max-h-[88%] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-2xl outline-none animate-slideUp"
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                    // Dialogs underneath listen for Escape and trap Tab on the document.
                    event.stopPropagation();
                    if (event.key === 'Escape') onClose();
                    if (event.key !== 'Tab') return;
                    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button, input'));
                    const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
                    if (document.activeElement !== edge && document.activeElement !== event.currentTarget) return;
                    event.preventDefault();
                    (event.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus();
                }}
            >
                <header className="flex shrink-0 items-center gap-3 py-3 pl-5 pr-3">
                    {icon}
                    <div className="min-w-0 flex-1">
                        <h2 className="truncate text-lg font-bold text-[var(--app-text)]">{title}</h2>
                        {subtitle && <p className="truncate text-xs text-[var(--app-muted)]">{subtitle}</p>}
                        {note}
                    </div>
                    <CloseButton onClick={onClose} />
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">{children}</div>
            </div>
        </ModalViewport>
    );
};

export default BottomSheet;
