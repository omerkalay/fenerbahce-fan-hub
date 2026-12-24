import MatchEventIcon from './MatchEventIcon';
import { formatMatchClock } from '../utils/matchClock';
import { getEventTitle, isVarEvent } from '../utils/matchEventText';
import type { MatchEvent } from '../types';

interface MatchScorersProps {
    events?: MatchEvent[];
    homeTeamId?: string | number;
    awayTeamId?: string | number;
    homeTeamName: string;
    awayTeamName: string;
}

interface ScorerLine {
    key: string;
    name: string;
    minutes: string[];
    isRedCard: boolean;
    /** The provider left the player out, so the line names the team. */
    isTeam: boolean;
}

const surnameOf = (name: string): string => name.split(' ').pop() || name;

/** One line per player with every goal minute together, red cards after the goals. */
const listLines = (events: MatchEvent[], teamId: string, teamName: string): ScorerLine[] => {
    const lines = new Map<string, ScorerLine>();
    const teamEvents = events.filter((event) => teamId !== '' && String(event.team ?? '') === teamId && !isVarEvent(event));
    for (const isRedCard of [false, true]) {
        for (const event of teamEvents) {
            if (isRedCard ? !event.isRedCard : !event.isGoal) continue;
            const name = event.player ? getEventTitle(event) : teamName;
            const note = event.isOwnGoal ? ' (K.K.)' : event.isPenalty ? ' (P)' : '';
            const key = `${isRedCard ? 'red' : 'goal'}-${name}`;
            const line = lines.get(key) ?? { key, name, minutes: [], isRedCard, isTeam: !event.player };
            line.minutes.push(`${formatMatchClock(event.clock)}${isRedCard ? '' : note}`);
            lines.set(key, line);
        }
    }
    const list = [...lines.values()];
    // Surnames keep the columns to one line each, unless two players share one.
    return list.map((line) => {
        const surname = surnameOf(line.name);
        const isShared = list.some((other) => other.name !== line.name && surnameOf(other.name) === surname);
        return line.isTeam || isShared ? line : { ...line, name: surname };
    });
};

const ScorerColumn = ({ lines, side, teamName }: { lines: ScorerLine[]; side: 'home' | 'away'; teamName: string }) => (
    <ul className={`min-w-0 space-y-2 ${side === 'home' ? 'text-right' : 'text-left'}`} aria-label={`${teamName} golleri ve kırmızı kartları`}>
        {lines.map((line) => (
            <li key={line.key} className="break-words text-sm font-bold leading-snug text-white">
                {line.isRedCard && <span className="sr-only">Kırmızı kart: </span>}
                {line.name}{' '}
                <span className="whitespace-nowrap font-semibold tabular-nums text-slate-400">
                    {line.isRedCard && <MatchEventIcon event={{ isRedCard: true }} className="mr-1 inline-block h-3 w-2.5 align-[-1px]" />}
                    {line.minutes.join(', ')}
                </span>
            </li>
        ))}
    </ul>
);

/** Who scored for each side, right under the score. */
export default function MatchScorers({ events = [], homeTeamId, awayTeamId, homeTeamName, awayTeamName }: MatchScorersProps) {
    const homeLines = listLines(events, String(homeTeamId ?? ''), homeTeamName);
    const awayLines = listLines(events, String(awayTeamId ?? ''), awayTeamName);
    if (homeLines.length === 0 && awayLines.length === 0) return null;

    return (
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)_1.25rem_minmax(0,1fr)] gap-3">
            <ScorerColumn lines={homeLines} side="home" teamName={homeTeamName} />
            <MatchEventIcon event={{ isGoal: true }} className="h-5 w-5" />
            <ScorerColumn lines={awayLines} side="away" teamName={awayTeamName} />
        </div>
    );
}
