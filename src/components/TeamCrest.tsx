import { useTheme } from '../contexts/themeContextDef';
import { resolveTeamCrest } from '../theme/teamCrest';
import type { StandingsRow } from '../types';

/** The crest of a team in a league table; the space stays when there is none. */
const TeamCrest = ({ team, className }: { team: StandingsRow['team']; className: string }) => {
    const { theme } = useTheme();
    const src = resolveTeamCrest({ theme, defaultSrc: team.logo, teamName: team.name });
    return (
        <span className={`block shrink-0 ${className}`}>
            {src && (
                <img
                    src={src}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-contain"
                    onError={(event) => { event.currentTarget.style.display = 'none'; }}
                />
            )}
        </span>
    );
};

export default TeamCrest;
