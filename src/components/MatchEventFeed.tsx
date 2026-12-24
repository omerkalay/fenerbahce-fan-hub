import EventVisual from './EventVisual';
import TeamLogo from './TeamLogo';
import { formatMatchClock } from '../utils/matchClock';
import { getAccessibleEventDetail, getEventDetail, getEventTitle } from '../utils/matchEventText';
import type { MatchEvent } from '../types';

export interface FeedTeam {
    /** Id used by the events. */
    eventTeamId?: string | number;
    crestId: number;
    name: string;
    logo?: string;
}

interface MatchEventFeedProps {
    events: MatchEvent[];
    home: FeedTeam;
    away: FeedTeam;
}

/** Full-width event rows, newest first. Goals stand out, the rest stay quiet. */
export default function MatchEventFeed({ events, home, away }: MatchEventFeedProps) {
    if (events.length === 0) return null;

    return (
        <ol className="divide-y divide-white/[0.07]" aria-label="Son olaylar">
            {[...events].reverse().map((event, index) => {
                const team = [home, away].find((side) => String(event.team ?? '') !== '' && String(side.eventTeamId ?? '') === String(event.team));
                const title = getEventTitle(event, team?.name);
                const detail = getEventDetail(event);
                const isGoal = Boolean(event.isGoal);

                return (
                    <li
                        key={`${event.clock}-${event.type}-${event.player}-${index}`}
                        className={`flex items-center gap-3 ${isGoal ? 'py-3' : 'py-2.5'}`}
                        aria-label={[formatMatchClock(event.clock), team?.name, title, getAccessibleEventDetail(event)].filter(Boolean).join(', ')}
                    >
                        <span className={`w-11 shrink-0 tabular-nums ${isGoal ? 'text-base font-black text-yellow-300' : 'text-[13px] font-semibold text-slate-500'}`}>{formatMatchClock(event.clock)}</span>
                        <span className="flex w-7 shrink-0 justify-center"><EventVisual event={event} /></span>
                        {isGoal ? (
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-base font-bold leading-tight text-white">{title}</span>
                                {detail !== 'Gol' && <span className="mt-0.5 block truncate text-[13px] text-slate-400">{detail}</span>}
                            </span>
                        ) : (
                            <span className="min-w-0 flex-1 truncate text-[13px] text-slate-500">
                                <span className="font-medium text-slate-300">{title}</span>
                                {detail && <span> · {detail}</span>}
                            </span>
                        )}
                        {team && (
                            <TeamLogo teamId={team.crestId} name={team.name} logoUrl={team.logo} wrapperClassName={`shrink-0 ${isGoal ? 'h-6 w-6' : 'h-[18px] w-[18px] opacity-70'}`} imageClassName="object-contain" />
                        )}
                    </li>
                );
            })}
        </ol>
    );
}
