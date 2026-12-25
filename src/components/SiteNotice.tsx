import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { SITE_NOTICE_EVENT } from '../utils/siteNotice';
import CloseButton from './CloseButton';

const VISIBLE_MS = 5_000;

/** The message strip above the bottom menu, on top of every window. */
const SiteNotice = () => {
    const [notice, setNotice] = useState<{ id: number; message: string } | null>(null);

    useEffect(() => {
        const show = (event: Event) => {
            const message = (event as CustomEvent<string>).detail;
            setNotice((current) => ({ id: (current?.id ?? 0) + 1, message }));
        };
        window.addEventListener(SITE_NOTICE_EVENT, show);
        return () => window.removeEventListener(SITE_NOTICE_EVENT, show);
    }, []);

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), VISIBLE_MS);
        return () => window.clearTimeout(timer);
    }, [notice]);

    return createPortal(
        <div role="status" className="site-notice">
            {notice && (
                <div key={notice.id} className="site-notice-box animate-slideUp">
                    <p>{notice.message}</p>
                    <CloseButton onClick={() => setNotice(null)} label="Mesajı kapat" />
                </div>
            )}
        </div>,
        document.body,
    );
};

export default SiteNotice;
