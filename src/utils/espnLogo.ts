const ESPN_LOGO = /^https?:\/\/a\.espncdn\.com(\/i\/teamlogos\/[^?#]+\.png)$/i;
/** The largest crest on the site is about 54px wide; this keeps it sharp on phones. */
const LOGO_PIXELS = 128;

/** ESPN's own resizer turns a 500px crest of about 100 KB into one of about 14 KB. */
export const shrinkEspnLogo = (url: string): string => (
    url.replace(ESPN_LOGO, `https://a.espncdn.com/combiner/i?img=$1&w=${LOGO_PIXELS}&h=${LOGO_PIXELS}`)
);
