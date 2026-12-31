import MatchEventIcon from './MatchEventIcon';
import { isVarEvent } from '../utils/matchEventText';
import type { MatchEvent } from '../types';

export default function EventVisual({ event }: { event: MatchEvent }) {
    if (isVarEvent(event)) {
        return (
            <span className="inline-flex h-5 min-w-7 items-center justify-center rounded bg-sky-400/15 px-1 text-[0.5625rem] font-black tracking-wide text-sky-300" aria-hidden="true">
                VAR
            </span>
        );
    }

    return (
        <span className="flex h-5 w-5 items-center justify-center" aria-hidden="true">
            <MatchEventIcon event={event} className={event.isGoal ? 'h-5 w-5' : 'h-4 w-3.5'} />
        </span>
    );
}
