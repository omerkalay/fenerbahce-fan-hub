import { Fragment } from 'react';
import PlayerButton from './player/PlayerButton';
import EventVisual from './EventVisual';
import { formatMatchClock } from '../utils/matchClock';
import { buildRunningScores, getAccessibleEventDetail, getEventDetail, getEventTitle, isVarEvent } from '../utils/matchEventText';
import type { MatchEvent } from '../types';

interface LiveMatchTimelineProps {
    events?: MatchEvent[];
    homeTeamId?: string | number;
    awayTeamId?: string | number;
    homeTeamName?: string;
    awayTeamName?: string;
    /** Current score, needed for the score after each goal. */
    homeScore?: string | number;
    awayScore?: string | number;
    /** Players open their page or card; false for past squads. */
    opensPlayers?: boolean;
}

type MatchPhase = 'İlk Yarı' | 'İkinci Yarı' | 'Uzatmalar';

const parseMinute = (clock: string): number => {
    const value = Number.parseInt(String(clock || '').match(/\d+/)?.[0] || '0', 10);
    return Number.isFinite(value) ? value : 0;
};

const getPhase = (clock: string): MatchPhase => {
    const minute = parseMinute(clock);
    return minute <= 45 ? 'İlk Yarı' : minute <= 90 ? 'İkinci Yarı' : 'Uzatmalar';
};

const EventSide = ({ event, align, fallbackTeamName, opensPlayer = false }: {
    event: MatchEvent;
    align: 'left' | 'right';
    fallbackTeamName?: string;
    opensPlayer?: boolean;
}) => {
    const title = getEventTitle(event, fallbackTeamName);
    const detail = getEventDetail(event);

    return (
        <div className={`min-w-0 ${align === 'right' ? 'text-right' : 'text-left'}`}>
            {title && (
                <p className={`line-clamp-2 break-words leading-tight ${event.isGoal ? 'text-sm font-bold text-white' : 'text-sm font-semibold text-slate-300'}`}>
                    <PlayerButton
                        name={event.player}
                        club={{ teamId: event.team }}
                        enabled={opensPlayer && !event.isOwnGoal && !isVarEvent(event)}
                        className={align === 'right' ? '!text-right' : ''}
                    >
                        {title}
                    </PlayerButton>
                </p>
            )}
            {detail && (
                <p className={`mt-1 line-clamp-2 break-words text-xs leading-tight text-slate-400`}>
                    {detail}
                </p>
            )}
        </div>
    );
};

export default function LiveMatchTimeline({
    events = [],
    homeTeamId,
    awayTeamId,
    homeTeamName = 'Ev sahibi',
    awayTeamName = 'Deplasman',
    homeScore,
    awayScore,
    opensPlayers = false,
}: LiveMatchTimelineProps) {
    const normalizedHomeId = String(homeTeamId ?? '');
    const normalizedAwayId = String(awayTeamId ?? '');
    const runningScores = buildRunningScores(events, homeTeamId, awayTeamId, { home: homeScore, away: awayScore });

    if (events.length === 0) {
        return (
            <div className="px-4 py-8 text-center text-sm leading-relaxed text-slate-400">
                Maç olayı henüz paylaşılmadı. Skor ve maç durumu güncellenmeye devam ediyor.
            </div>
        );
    }

    return (
        <div>
            <ol className="relative">
                {events.map((event, index) => {
                    const phase = getPhase(event.clock);
                    const previousPhase = index > 0 ? getPhase(events[index - 1].clock) : null;
                    const showPhase = phase !== previousPhase;
                    const teamId = String(event.team ?? '');
                    const isHomeEvent = teamId !== '' && teamId === normalizedHomeId;
                    const isAwayEvent = teamId !== '' && teamId === normalizedAwayId;
                    const accessibleSide = isHomeEvent ? homeTeamName : isAwayEvent ? awayTeamName : 'Tarafsız';
                    const fallbackTeamName = isHomeEvent ? homeTeamName : isAwayEvent ? awayTeamName : '';
                    const visibleTitle = getEventTitle(event, fallbackTeamName);
                    const accessibleTitle = event.player || (!event.isYellowCard && !event.isRedCard)
                        ? visibleTitle
                        : '';

                    return (
                        <Fragment key={`${event.clock}-${event.type}-${event.player}-${index}`}>
                            {showPhase && (
                                <li className="border-b border-white/[0.07] pb-2 pt-5 text-center text-xs font-semibold text-slate-400 first:pt-1" aria-hidden="true">
                                    {phase}
                                </li>
                            )}
                            <li
                                className={`grid grid-cols-[minmax(0,1fr)_3.25rem_minmax(0,1fr)] items-center gap-2 border-b border-white/[0.07] last:border-b-0 ${event.isGoal ? 'py-4' : 'py-3'}`}
                                aria-label={[formatMatchClock(event.clock), accessibleSide, accessibleTitle, getAccessibleEventDetail(event)].filter(Boolean).join(', ')}
                            >
                                <div className="min-w-0 pr-1">
                                    {isHomeEvent && <EventSide event={event} align="right" fallbackTeamName={fallbackTeamName} opensPlayer={opensPlayers} />}
                                </div>
                                <div className="flex flex-col items-center justify-center gap-1">
                                    <span className={`tabular-nums ${event.isGoal ? 'text-sm font-bold text-yellow-400' : 'text-xs font-semibold text-slate-400'}`}>{formatMatchClock(event.clock)}</span>
                                    <EventVisual event={event} />
                                    {runningScores.has(index) && <span className="text-xs font-bold tabular-nums text-white">{runningScores.get(index)}</span>}
                                </div>
                                <div className="min-w-0 pl-1">
                                    {isAwayEvent && <EventSide event={event} align="left" fallbackTeamName={fallbackTeamName} opensPlayer={opensPlayers} />}
                                    {!isHomeEvent && !isAwayEvent && <EventSide event={event} align="left" />}
                                </div>
                            </li>
                        </Fragment>
                    );
                })}
            </ol>
        </div>
    );
}
