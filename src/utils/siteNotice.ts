export const SITE_NOTICE_EVENT = 'fbhub-notice';

export interface SiteNoticeAction { label: string; run: () => void }
export interface SiteNoticeDetail { message: string; action?: SiteNoticeAction }

/** Shows a short message inside the site instead of the browser's own window. */
export const showSiteNotice = (message: string, action?: SiteNoticeAction): void => {
    window.dispatchEvent(new CustomEvent<SiteNoticeDetail>(SITE_NOTICE_EVENT, { detail: { message, action } }));
};

/** A message about the page would cover the buttons of a window opened over it. */
export const clearSiteNotice = (): void => showSiteNotice('');
