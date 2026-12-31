import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { SITE_NOTICE_EVENT, type SiteNoticeDetail } from '../utils/siteNotice';
import CloseButton from './CloseButton';

const VISIBLE_MS = 5_000;

/** The message strip above the bottom menu, on top of every window. */
const SiteNotice = () => {
    const [notice, setNotice] = useState<(SiteNoticeDetail & { id: number }) | null>(null);

    useEffect(() => {
        const show = (event: Event) => {
            const { detail } = event as CustomEvent<SiteNoticeDetail>;
            setNotice((current) => (detail.message ? { ...detail, id: (current?.id ?? 0) + 1 } : null));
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
                    {notice.action && (
                        <button
                            type="button"
                            className="min-h-11 shrink-0 px-3 text-sm font-semibold text-yellow-400"
                            onClick={() => {
                                notice.action?.run();
                                setNotice(null);
                            }}
                        >
                            {notice.action.label}
                        </button>
                    )}
                    <CloseButton onClick={() => setNotice(null)} label="Mesajı kapat" />
                </div>
            )}
        </div>,
        document.body,
    );
};

export default SiteNotice;
