import { Globe, Instagram, Youtube } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ShareLink, ShareSite } from '../types';

export const ShareSiteIcon = ({ site, className = 'h-5 w-5' }: { site: ShareSite; className?: string }) => {
    if (site === 'x') {
        return (
            <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24h-6.657l-5.214-6.817-5.966 6.817H1.68l7.73-8.835L1.254 2.25h6.826l4.713 6.231 5.45-6.231zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77z" />
            </svg>
        );
    }
    if (site === 'instagram') return <Instagram className={className} aria-hidden="true" />;
    if (site === 'youtube') return <Youtube className={className} aria-hidden="true" />;
    return <Globe className={className} aria-hidden="true" />;
};

interface ShareLinkCardProps {
    link: ShareLink;
    imageUrl?: string | null;
    /** Takes the place of the picture. */
    media?: ReactNode;
}

/** Shows a shared tweet or page as a card, without loading anything from that site. */
const ShareLinkCard = ({ link, imageUrl, media }: ShareLinkCardProps) => (
    <div className="share-link-card">
        <div className="share-link-head">
            <span className="share-link-badge"><ShareSiteIcon site={link.site} className="h-4 w-4" /></span>
            <span className="share-link-source">
                <strong>{link.author || link.siteName}</strong>
                {(link.handle || link.author) && <small>{link.handle || link.siteName}</small>}
            </span>
        </div>
        {link.title && <p className="share-link-title">{link.title}</p>}
        {link.text && <p className="share-link-text">{link.text}</p>}
        {media ?? (imageUrl && <img src={imageUrl} alt="" className="share-link-image" />)}
    </div>
);

export default ShareLinkCard;
