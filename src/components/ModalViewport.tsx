import { useEffect, useLayoutEffect, useRef, type HTMLAttributes } from 'react';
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

/** Keep dialogs outside transformed/blurred ancestors and inside the visible safe area. */
export default function ModalViewport({ className = '', children, onClose, pullToClose = true, ...props }: ModalViewportProps) {
    const ref = useRef<HTMLDivElement>(null);
    const sheetRef = useRef<HTMLElement>(null);
    const canPull = Boolean(onClose) && pullToClose;

    useBackStep(Boolean(onClose), onClose ?? NOTHING);

    useEffect(clearSiteNotice, []);

    useLayoutEffect(() => {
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

    return createPortal(
        <div {...props} className={`modal-backdrop ${className}`}>
            <div ref={ref} className={`modal-viewport ${className}`} data-pull={canPull || undefined}>{children}</div>
        </div>,
        document.body,
    );
}
