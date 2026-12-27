import PlayerImage from './PlayerImage';
import { PlayerAvailabilityIcon, PlayerAvailabilityLabel } from './PlayerAvailabilityMark';
import { getAvailability, type AvailabilityMap } from '../utils/playerAvailability';
import { describePosition } from '../utils/playerPosition';
import type { Player } from '../types';

interface PlayerListRowProps {
    player: Player;
    availability?: AvailabilityMap;
    disabled?: boolean;
    onClick: () => void;
}

/** One player in a list window: photo, name, position or absence, and shirt number. */
const PlayerListRow = ({ player, availability, disabled, onClick }: PlayerListRowProps) => {
    const entry = getAvailability(availability, player);
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="flex min-h-14 w-full items-center gap-3 px-5 py-2 text-left transition-colors hover:bg-[var(--app-wash)] active:bg-[var(--app-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-yellow-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
            <span className="relative shrink-0">
                {entry && <PlayerAvailabilityIcon entry={entry} className="-right-1 -top-0.5" />}
                <span className={`block h-11 w-11 overflow-hidden rounded-full bg-slate-800 ${entry ? 'opacity-60' : ''}`}>
                    <PlayerImage
                        src={player.photo}
                        alt=""
                        className="h-full w-full object-cover"
                        fallback={<span className="flex h-full w-full items-center justify-center text-xs font-bold text-slate-400">{player.number}</span>}
                    />
                </span>
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-[var(--app-text)]">{player.name}</span>
                <span className="block text-[13px] text-[var(--app-muted)]">
                    {entry ? <PlayerAvailabilityLabel entry={entry} /> : describePosition(player)}
                </span>
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--app-muted)]">{player.number}</span>
        </button>
    );
};

export default PlayerListRow;
