import MatchEventIcon, { AssistBootIcon } from '../MatchEventIcon';
import type { PlayerContribution } from '../../utils/lineupContributions';

/** A ball per goal and a boot per assist, collapsed to a count past two. */
export default function PlayerBadges({ contribution, className = '' }: { contribution: PlayerContribution | null; className?: string }) {
    if (!contribution || (contribution.goals === 0 && contribution.assists === 0)) return null;
    const goalLabel = `${contribution.goals} gol`;
    const assistLabel = `${contribution.assists} asist`;
    return (
        <span className={`inline-flex items-center gap-0.5 ${className}`} aria-label={[contribution.goals ? goalLabel : '', contribution.assists ? assistLabel : ''].filter(Boolean).join(', ')}>
            {contribution.goals > 0 && (contribution.goals > 2
                ? <span className="inline-flex items-center text-[0.5625rem] font-black text-yellow-300"><MatchEventIcon event={{ isGoal: true }} className="h-4 w-4" />×{contribution.goals}</span>
                : Array.from({ length: contribution.goals }, (_, index) => <MatchEventIcon key={`g${index}`} event={{ isGoal: true }} className="h-4 w-4" />))}
            {contribution.assists > 0 && (contribution.assists > 2
                ? <span className="inline-flex items-center text-[0.5625rem] font-black text-yellow-300"><AssistBootIcon className="h-4 w-4" />×{contribution.assists}</span>
                : Array.from({ length: contribution.assists }, (_, index) => <AssistBootIcon key={`a${index}`} className="h-4 w-4" />))}
        </span>
    );
}
