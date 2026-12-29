import type { ClubSquadPlayer } from '../../types';
import PlayerButton from '../player/PlayerButton';
import PlayerAvatar from '../statistics/PlayerAvatar';

interface ClubSquadRowProps {
    player: ClubSquadPlayer;
    team: { id: string; name: string };
    name: string;
    photo: string | null;
}

const Count = ({ value, unit }: { value: number; unit: string }) => (
    <span><b className="text-base tabular-nums text-[var(--app-text)]">{value}</b> {unit}</span>
);

/** A player in a club's page. Keepers and players without a goal or assist show their matches. */
const ClubSquadRow = ({ player, team, name, photo }: ClubSquadRowProps) => {
    const { goals, assists, matches } = player;
    return (
        <li className="border-b border-[var(--app-border)] last:border-0">
            <PlayerButton name={player.name} club={{ teamId: team.id, playerId: player.id, photo }} className="flex w-full items-center gap-3 py-2.5">
                <PlayerAvatar name={name} photo={photo} team={team} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--app-text)]">{name}</span>
                <span className="flex shrink-0 gap-2.5 text-[13px] text-[var(--app-muted)]">
                    {goals > 0 && <Count value={goals} unit="gol" />}
                    {assists > 0 && <Count value={assists} unit="asist" />}
                    {goals === 0 && assists === 0 && <Count value={matches} unit="maç" />}
                </span>
            </PlayerButton>
        </li>
    );
};

export default ClubSquadRow;
