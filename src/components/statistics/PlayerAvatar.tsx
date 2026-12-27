import type { ReactNode } from 'react';
import { localizeTeamName } from '../../utils/localize';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import PlayerImage from '../PlayerImage';
import TeamLogo from '../TeamLogo';

const getInitials = (name: string): string => {
    const parts = name.split(' ').filter(Boolean);
    return [parts[0], parts.length > 1 ? parts[parts.length - 1] : '']
        .map((part = '') => part.slice(0, 1))
        .join('')
        .toLocaleUpperCase('tr-TR');
};

interface PlayerAvatarProps {
    name: string;
    photo?: string | null;
    /** The crest stands in for a missing photo of another club's player. */
    team?: { id: string; name: string };
}

/** Round player photo of the statistics rows, with the club's crest or initials when there is none. */
const PlayerAvatar = ({ name, photo, team }: PlayerAvatarProps) => {
    const fallback: ReactNode = team
        ? <TeamLogo teamId={null} name={localizeTeamName(team.name)} logoUrl={buildEspnTeamLogoUrl(team.id)} wrapperClassName="h-6 w-6" />
        : <span aria-hidden="true">{getInitials(name)}</span>;
    return (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-[13px] font-bold text-slate-300">
            <PlayerImage src={photo} alt="" className="h-full w-full object-cover object-top" fallback={fallback} />
        </span>
    );
};

export default PlayerAvatar;
