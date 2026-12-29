import MatchEventIcon from './MatchEventIcon';
import PlayerButton from './player/PlayerButton';
import { listScorerLines, type ScorerLine } from '../utils/matchScorers';
import type { MatchEvent } from '../types';

interface MatchScorersProps {
    events?: MatchEvent[];
    homeTeamId?: string | number;
    awayTeamId?: string | number;
    homeTeamName: string;
    awayTeamName: string;
    /** Players open their page or card; not where the whole card is one button. */
    opensPlayers?: boolean;
}

const ScorerColumn = ({ lines, side, teamId, teamName, opensPlayers }: { lines: ScorerLine[]; side: 'home' | 'away'; teamId?: string | number; teamName: string; opensPlayers: boolean }) => (
    <ul className={`min-w-0 space-y-2.5 ${side === 'home' ? 'text-right' : 'text-left'}`} aria-label={`${teamName} golleri ve kırmızı kartları`}>
        {lines.map((line) => (
            // The icons stand under each other on the inner edge, next to the other team.
            <li key={line.key} className={`flex gap-2 ${side === 'home' ? 'flex-row-reverse' : ''}`}>
                <span className="flex h-5 w-[18px] shrink-0 items-center justify-center">
                    <MatchEventIcon event={line.isRedCard ? { isRedCard: true } : { isGoal: true }} className={line.isRedCard ? 'h-[15px] w-[11px]' : 'h-[18px] w-[18px]'} />
                </span>
                <div className="min-w-0">
                    <p className="break-words text-sm font-bold leading-5 text-white">
                        {line.isRedCard && <span className="sr-only">Kırmızı kart: </span>}
                        <PlayerButton name={line.player} club={{ teamId }} enabled={opensPlayers && !line.isOwnGoal} className={side === 'home' ? '!text-right' : ''}>{line.name}</PlayerButton>{' '}
                        <span className="whitespace-nowrap font-semibold tabular-nums text-slate-400">{line.minute}</span>
                    </p>
                    {line.assist && <p className="break-words text-xs leading-4 text-slate-400">Asist: {line.assist}</p>}
                </div>
            </li>
        ))}
    </ul>
);

/** Who scored for each side, right under the score. */
export default function MatchScorers({ events = [], homeTeamId, awayTeamId, homeTeamName, awayTeamName, opensPlayers = false }: MatchScorersProps) {
    const homeLines = listScorerLines(events, String(homeTeamId ?? ''), homeTeamName);
    const awayLines = listScorerLines(events, String(awayTeamId ?? ''), awayTeamName);
    if (homeLines.length === 0 && awayLines.length === 0) return null;

    return (
        <div className="mt-5 grid grid-cols-2 gap-5">
            <ScorerColumn lines={homeLines} side="home" teamId={homeTeamId} opensPlayers={opensPlayers} teamName={homeTeamName} />
            <ScorerColumn lines={awayLines} side="away" teamId={awayTeamId} opensPlayers={opensPlayers} teamName={awayTeamName} />
        </div>
    );
}
