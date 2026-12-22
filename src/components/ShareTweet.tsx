import { useEffect, useRef, useState } from 'react';
import { getTweetId, renderTweet } from '../utils/tweetEmbed';
import ShareLinkCard from './ShareLinkCard';
import type { ShareLink } from '../types';

/**
 * Shows the real tweet with its photos and videos. The plain text card stays
 * visible until X answers, and for good when it doesn't.
 */
const ShareTweet = ({ link }: { link: ShareLink }) => {
    const hostRef = useRef<HTMLDivElement>(null);
    const [ready, setReady] = useState(false);
    const tweetId = getTweetId(link.url);

    useEffect(() => {
        setReady(false);
        const host = hostRef.current;
        if (!tweetId || !host) return;
        let active = true;
        const target = document.createElement('div');
        host.appendChild(target);
        renderTweet(tweetId, target)
            .then((shown) => {
                if (active) setReady(shown);
            })
            .catch((embedError) => console.warn('Tweet embed skipped:', embedError));
        return () => {
            active = false;
            target.remove();
        };
    }, [tweetId]);

    return (
        <div className="share-tweet">
            <div ref={hostRef} className={`share-tweet-embed ${ready ? 'is-ready' : ''}`} />
            {!ready && <ShareLinkCard link={link} />}
        </div>
    );
};

export default ShareTweet;
