import { useEffect, useLayoutEffect, useRef, type HTMLAttributes, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { useBackStep } from '../hooks/useBackStep';
import { useSwipeDownToClose } from '../hooks/useSwipeDownToClose';
import { clearSiteNotice } from '../utils/siteNotice';
import { slideAway } from '../utils/windowExit';

interface ModalViewportProps extends HTMLAttributes<HTMLDivElement> {
    /** Closes the window: used by the phone's back button and by pulling the window down. */
    onClose?: () => void;
    /** False for forms, where a pull could throw text away, and for windows that listen to the finger themselves. */
    pullToClose?: boolean;
}

const NOTHING = () => undefined;

/** The second tap of a double tap that opened the window lands beside it. */
const OPENING_MS = 400;
/** A tap this close to the window was meant for its edge. */
const EDGE = 24;

/** Keep dialogs outside transformed/blurred ancestors and inside the visible safe area. */
export default function ModalViewport({ className = '', children, onClose, pullToClose = true, ...props }: ModalViewportProps) {
    const ref = useRef<HTMLDivElement>(null);
    const sheetRef = useRef<HTMLElement>(null);
    const openedAt = useRef(0);
    const canPull = Boolean(onClose) && pullToClose;

    useBackStep(Boolean(onClose), onClose ?? NOTHING);

    useEffect(clearSiteNotice, []);

    useLayoutEffect(() => {
        openedAt.current = Date.now();
        const backdrop = ref.current?.parentElement;
        sheetRef.current = ref.current?.firstElementChild as HTMLElement | null;
        return () => {
            if (backdrop) slideAway(backdrop);
        };
    }, []);
    useSwipeDownToClose(sheetRef, onClose ?? NOTHING, canPull);

    useLayoutEffect(() => {
        const viewport = window.visualViewport;
        if (!viewport) return;
        const update = () => {
            ref.current?.style.setProperty('--modal-height', `${viewport.height}px`);
            ref.current?.style.setProperty('--modal-top', `${viewport.offsetTop}px`);
        };
        update();
        viewport.addEventListener('resize', update);
        viewport.addEventListener('scroll', update);
        return () => {
            viewport.removeEventListener('resize', update);
            viewport.removeEventListener('scroll', update);
        };
    }, []);

    const ignoreStrayTap = (event: MouseEvent) => {
        const sheet = sheetRef.current;
        // A click without a finger or mouse behind it (keyboard, screen reader) has no detail.
        if (!event.detail || !sheet || sheet.contains(event.target as Node) || !event.currentTarget.contains(event.target as Node)) return;
        const { left, right, top, bottom } = sheet.getBoundingClientRect();
        const { clientX: x, clientY: y } = event;
        const isAtEdge = x > left - EDGE && x < right + EDGE && y > top - EDGE && y < bottom + EDGE;
        if (isAtEdge || Date.now() - openedAt.current < OPENING_MS) event.stopPropagation();
    };

    return createPortal(
        <div onClickCapture={ignoreStrayTap} {...props} className={`modal-backdrop ${className}`}>
            <div ref={ref} className={`modal-viewport ${className}`} data-pull={canPull || undefined}>{children}</div>
        </div>,
        document.body,
    );
}
