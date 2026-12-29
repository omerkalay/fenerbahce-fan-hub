import { localizePlayerName } from '../../utils/playerDisplay';
import type { LineupPlayer } from '../../types';
import PlayerButton from '../player/PlayerButton';

interface BenchListProps {
    /** Only the players who stayed on the bench; the others are in the substitution list. */
    bench: LineupPlayer[];
    /** ESPN id of the club, whose players open their page or card; left out for past squads. */
    clubId?: string | number | null;
}

export default function BenchList({ bench, clubId }: BenchListProps) {
    if (bench.length === 0) return null;

    return (
        <div className="mt-5">
            <p className="mb-1 text-sm font-bold text-white">Yedekler</p>
            <div className="grid grid-cols-2 gap-x-4">
                {bench.map((player, index) => (
                    <PlayerButton
                        key={index}
                        name={player.name}
                        club={{ teamId: clubId }}
                        className="flex min-h-10 min-w-0 items-center gap-2 text-[13px]"
                    >
                        <span className="w-6 shrink-0 font-semibold text-slate-500 tabular-nums">{player.jersey || '-'}</span>
                        <span className="min-w-0 truncate text-slate-300">{localizePlayerName(player.name)}</span>
                    </PlayerButton>
                ))}
            </div>
        </div>
    );
}
