export const SITE_NOTICE_EVENT = 'fbhub-notice';

/** Shows a short message inside the site instead of the browser's own window. */
export const showSiteNotice = (message: string): void => {
    window.dispatchEvent(new CustomEvent<string>(SITE_NOTICE_EVENT, { detail: message }));
};
