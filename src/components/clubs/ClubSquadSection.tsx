import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useClubCards } from '../../contexts/clubCardsContextDef';
import { useClubPlayerLook } from '../../hooks/useClubPlayerLook';
import { fetchClubSquad } from '../../services/api';
import type { ClubSquadPlayer } from '../../types';
import { formatMarketValue } from '../../utils/marketValue';
import ClubSquadRow from './ClubSquadRow';

const SHOWN_PLAYERS = 3;

interface ClubSquadSectionProps {
    team: { id: string; name: string };
    leagueSlug: string;
}

/** The club's leading scorers and the way to its whole squad, inside the club's page. */
const ClubSquadSection = ({ team, leagueSlug }: ClubSquadSectionProps) => {
    const [squad, setSquad] = useState<ClubSquadPlayer[]>([]);
    const { lookOf, squadValue } = useClubPlayerLook(team.id);
    const openCard = useClubCards();

    useEffect(() => {
        let active = true;
        // Without the squad the page keeps the club's numbers and matches.
        fetchClubSquad(team.id, leagueSlug).then((players) => active && setSquad(players), () => undefined);
        return () => {
            active = false;
        };
    }, [leagueSlug, team.id]);

    const leading = squad.filter(({ goals, assists }) => goals + assists > 0)
        .sort((left, right) => right.goals - left.goals || right.assists - left.assists)
        .slice(0, SHOWN_PLAYERS);

    return (
        <>
            {squad.length > 0 && (
                <section className="mt-5" aria-label="Öne çıkan oyuncuları">
                    {leading.length > 0 && (
                        <>
                            <h3 className="text-sm font-bold text-[var(--app-text)]">Öne çıkan oyuncuları</h3>
                            <ul className="mt-1">
                                {leading.map((player) => <ClubSquadRow key={player.id} player={player} team={team} {...lookOf(player.name, player.id)} />)}
                            </ul>
                        </>
                    )}
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => openCard?.({ kind: 'squad', teamId: team.id, teamName: team.name, leagueSlug })}
                        className="flex min-h-11 w-full items-center justify-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-[var(--app-text)]"
                    >
                        Tüm kadro ({squad.length})
                        <ChevronRight size={14} aria-hidden="true" />
                    </button>
                </section>
            )}
            {squadValue !== null && squadValue > 0 && (
                <dl className="flex items-center justify-between gap-4 border-y border-[var(--app-border)] py-3 text-[15px]">
                    <dt className="text-[var(--app-text-soft)]">Kadro değeri</dt>
                    <dd className="font-bold tabular-nums text-[var(--app-text)]">{formatMarketValue(squadValue)}</dd>
                </dl>
            )}
        </>
    );
};

export default ClubSquadSection;
