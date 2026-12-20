import MatchEventIcon from '../MatchEventIcon';
import type { PlayerContribution } from '../../utils/lineupContributions';

/** ⚽ per goal and 👟 per assist, collapsed to a count past two. */
export default function PlayerBadges({ contribution, className = '' }: { contribution: PlayerContribution | null; className?: string }) {
    if (!contribution || (contribution.goals === 0 && contribution.assists === 0)) return null;
    const goalLabel = `${contribution.goals} gol`;
    const assistLabel = `${contribution.assists} asist`;
    return (
        <span className={`inline-flex items-center gap-0.5 ${className}`} aria-label={[contribution.goals ? goalLabel : '', contribution.assists ? assistLabel : ''].filter(Boolean).join(', ')}>
            {contribution.goals > 0 && (contribution.goals > 2
                ? <span className="inline-flex items-center text-[9px] font-black text-yellow-300"><MatchEventIcon event={{ isGoal: true }} className="h-3 w-3" />×{contribution.goals}</span>
                : Array.from({ length: contribution.goals }, (_, index) => <MatchEventIcon key={`g${index}`} event={{ isGoal: true }} className="h-3 w-3" />))}
            {contribution.assists > 0 && (
                <span className="text-[10px] leading-none" aria-hidden="true">{contribution.assists > 2 ? `👟×${contribution.assists}` : '👟'.repeat(contribution.assists)}</span>
            )}
        </span>
    );
}
