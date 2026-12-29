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
    <ul className={`min-w-0 space-y-2 ${side === 'home' ? 'text-right' : 'text-left'}`} aria-label={`${teamName} golleri ve kırmızı kartları`}>
        {lines.map((line) => (
            <li key={line.key} className="break-words text-sm font-bold leading-snug text-white">
                {line.isRedCard && <span className="sr-only">Kırmızı kart: </span>}
                <PlayerButton name={line.player} club={{ teamId }} enabled={opensPlayers && !line.isOwnGoal} className={side === 'home' ? '!text-right' : ''}>{line.name}</PlayerButton>{' '}
                <span className="whitespace-nowrap font-semibold tabular-nums text-slate-400">
                    {line.isRedCard && <MatchEventIcon event={{ isRedCard: true }} className="mr-1 inline-block h-3 w-2.5 align-[-1px]" />}
                    {line.minutes.join(', ')}
                </span>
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
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)_1.25rem_minmax(0,1fr)] gap-3">
            <ScorerColumn lines={homeLines} side="home" teamId={homeTeamId} opensPlayers={opensPlayers} teamName={homeTeamName} />
            <MatchEventIcon event={{ isGoal: true }} className="h-5 w-5" />
            <ScorerColumn lines={awayLines} side="away" teamId={awayTeamId} opensPlayers={opensPlayers} teamName={awayTeamName} />
        </div>
    );
}
