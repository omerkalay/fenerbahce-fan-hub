import { isFenerbahceTeamName } from '../theme/teamCrest';
import type { LeagueMatch, LeagueMatchTeam, LiveLeagueMatch } from '../types';
import { localizeTeamName } from '../utils/localize';
import { buildEspnTeamLogoUrl } from '../utils/uefaTeamCrest';
import TeamButton from './clubs/TeamButton';
import TeamLogo from './TeamLogo';

const timeFormat = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('tr-TR', { weekday: 'short' });

interface WeekMatchRowProps {
    match: LeagueMatch;
    /** The same match in today's list, with its running score. */
    live?: LiveLeagueMatch;
    /** Inside a larger button: clubs do not open their cards, and the day stands over the time. */
    compact?: boolean;
}

const Team = ({ team, compact, away = false }: { team: LeagueMatchTeam; compact: boolean; away?: boolean }) => (
    <TeamButton teamId={compact ? null : team.id} className={`flex min-w-0 items-center gap-2 max-[359px]:gap-1 ${away ? '' : 'flex-row-reverse'}`}>
        <TeamLogo teamId={null} name={team.name} logoUrl={buildEspnTeamLogoUrl(team.id)} wrapperClassName="h-6 w-6 shrink-0 max-[359px]:h-5 max-[359px]:w-5" />
        <span className={`truncate text-sm font-semibold max-[359px]:text-xs ${isFenerbahceTeamName(team.name) ? 'text-yellow-400' : 'text-white'}`}>
            {localizeTeamName(team.shortName)}
        </span>
    </TeamButton>
);

/** One league match: the score, the running score with its minute, or the kickoff. */
const WeekMatchRow = ({ match, live, compact = false }: WeekMatchRowProps) => {
    const shown = live && live.state !== 'pre' ? live : match;
    const hasScore = shown.homeGoals !== null && shown.awayGoals !== null;
    const isOwn = isFenerbahceTeamName(match.home.name) || isFenerbahceTeamName(match.away.name);
    const tone = isOwn ? 'text-yellow-400' : hasScore ? 'text-white' : 'text-slate-300';
    const kickoff = new Date(match.date);
    return (
        <span className="grid grid-cols-[minmax(0,1fr)_3.75rem_minmax(0,1fr)] items-center gap-x-1 border-b border-white/5 py-2.5 max-[359px]:grid-cols-[minmax(0,1fr)_3rem_minmax(0,1fr)]">
            <Team team={match.home} compact={compact} />
            <span className={`text-center text-sm tabular-nums ${tone}`}>
                {hasScore
                    ? <b>{shown.homeGoals} - {shown.awayGoals}</b>
                    : match.postponed ? <span className="text-xs text-slate-400">Ertelendi</span>
                        : match.timeValid ? (
                            <>
                                {compact && <span className="block text-xs text-slate-400">{dayFormat.format(kickoff)}</span>}
                                {timeFormat.format(kickoff)}
                            </>
                        ) : '-'}
                {live?.state === 'live' && <span className="block text-xs text-yellow-400">{live.clock}</span>}
            </span>
            <Team team={match.away} compact={compact} away />
        </span>
    );
};

export default WeekMatchRow;
