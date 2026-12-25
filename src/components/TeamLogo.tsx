import { useState } from 'react';
import clsx from 'clsx';
import { BACKEND_URL } from '../services/api';
import { useTheme } from '../contexts/themeContextDef';
import {
    FENERBAHCE_ANNIVERSARY_CREST_URL,
    resolveTeamCrest
} from '../theme/teamCrest';

const buildLogoUrl = (teamId: number): string => `${BACKEND_URL}/team-image/${teamId}`;

interface TeamLogoProps {
    teamId: number | null | undefined;
    name?: string;
    logoUrl?: string | null;
    wrapperClassName?: string;
    imageClassName?: string;
}

const TeamLogo = ({
    teamId,
    name = 'Takım',
    logoUrl,
    wrapperClassName = '',
    imageClassName = ''
}: TeamLogoProps) => {
    const { theme } = useTheme();
    const src = logoUrl || (teamId ? buildLogoUrl(teamId) : null);
    const displaySrc = resolveTeamCrest({ theme, defaultSrc: src, teamName: name });
    const usesAnniversaryCrest = displaySrc === FENERBAHCE_ANNIVERSARY_CREST_URL;
    // Tied to the picture itself: a cached crest can load before effects run, so an effect must not reset this.
    const [outcome, setOutcome] = useState<{ src: string | null; status: 'ready' | 'error' } | null>(null);
    const status = outcome?.src === displaySrc ? outcome.status : 'loading';

    const initials = name
        ?.split(' ')
        .filter(Boolean)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || '??';

    return (
        <div className={clsx('relative overflow-hidden', wrapperClassName)}>
            {displaySrc && (usesAnniversaryCrest || status !== 'error') ? (
                <img
                    src={displaySrc}
                    alt={`${name} logosu`}
                    crossOrigin={usesAnniversaryCrest ? undefined : 'anonymous'}
                    className={clsx(
                        'w-full h-full object-contain transition-opacity duration-300',
                        imageClassName
                    )}
                    onLoad={() => setOutcome({ src: displaySrc, status: 'ready' })}
                    onError={usesAnniversaryCrest ? undefined : () => setOutcome({ src: displaySrc, status: 'error' })}
                />
            ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 uppercase font-bold bg-white/5 rounded-full">
                    {initials}
                </div>
            )}
            {displaySrc && !usesAnniversaryCrest && status === 'loading' && (
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer rounded-full"
                    style={{ backgroundSize: '200% 100%' }} />
            )}
        </div>
    );
};

export default TeamLogo;
