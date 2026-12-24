import { useState } from 'react';
import { Play } from 'lucide-react';
import ShareLinkCard from './ShareLinkCard';
import type { YouTubeVideo } from '../utils/youtube';
import type { ShareLink } from '../types';

interface ShareVideoProps {
    link: ShareLink;
    video: YouTubeVideo;
    imageUrl: string | null;
}

/** A shared YouTube video. The player comes straight from YouTube, and only once the fan taps play. */
const ShareVideo = ({ link, video, imageUrl }: ShareVideoProps) => {
    const [playing, setPlaying] = useState(false);

    return (
        <ShareLinkCard
            link={link}
            media={(
                <div className={`share-video ${video.isShort ? 'is-short' : ''}`}>
                    {playing ? (
                        // YouTube refuses to play without knowing which site shows the player.
                        <iframe
                            src={video.embedUrl}
                            title={link.title || 'YouTube videosu'}
                            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                            allowFullScreen
                            referrerPolicy="strict-origin-when-cross-origin"
                        />
                    ) : (
                        <button type="button" onClick={() => setPlaying(true)} aria-label="Videoyu oynat">
                            {imageUrl && <img src={imageUrl} alt="" />}
                            <span className="share-video-play"><Play className="h-7 w-7" fill="currentColor" aria-hidden="true" /></span>
                        </button>
                    )}
                </div>
            )}
        />
    );
};

export default ShareVideo;
