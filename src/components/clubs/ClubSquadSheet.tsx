import { useEffect, useState } from 'react';
import type { ClubCard } from '../../contexts/clubCardsContextDef';
import { useClubPlayerLook } from '../../hooks/useClubPlayerLook';
import { fetchClubSquad } from '../../services/api';
import type { ClubSquadPlayer } from '../../types';
import { shortTeamName } from '../../utils/localize';
import BottomSheet from '../BottomSheet';
import { CLUB_CARD_LAYER } from '../modalLayers';
import ClubSquadRow from './ClubSquadRow';

const LINES: Array<{ position: ClubSquadPlayer['position']; label: string }> = [
    { position: 'G', label: 'Kaleciler' },
    { position: 'D', label: 'Defans' },
    { position: 'M', label: 'Orta saha' },
    { position: 'F', label: 'Forvet' },
    { position: null, label: 'Diğer' }
];

/** Everyone in a club's squad, line by line, the most used first. */
const ClubSquadSheet = ({ card, onClose }: { card: Extract<ClubCard, { kind: 'squad' }>; onClose: () => void }) => {
    const { teamId, teamName, leagueSlug } = card;
    const [squad, setSquad] = useState<ClubSquadPlayer[] | null>(null);
    const [failed, setFailed] = useState(false);
    const { lookOf } = useClubPlayerLook(teamId);

    useEffect(() => {
        let active = true;
        fetchClubSquad(teamId, leagueSlug).then((players) => active && setSquad(players), () => active && setFailed(true));
        return () => {
            active = false;
        };
    }, [leagueSlug, teamId]);

    return (
        <BottomSheet title="Tüm kadro" subtitle={shortTeamName(teamName)} layer={CLUB_CARD_LAYER} onClose={onClose}>
            <div className="space-y-5 px-5 pb-3 pt-1">
                {failed && <p className="py-6 text-center text-sm text-[var(--app-muted)]">Kadro şu anda yüklenemedi.</p>}
                {LINES.map(({ position, label }) => {
                    const players = (squad ?? []).filter((player) => player.position === position)
                        .sort((left, right) => right.matches - left.matches);
                    return players.length > 0 && (
                        <section key={label} aria-label={label}>
                            <h3 className="text-base font-bold text-[var(--app-text)]">{label}</h3>
                            <ul className="mt-1">
                                {players.map((player) => (
                                    <ClubSquadRow key={player.id} player={player} team={{ id: teamId, name: teamName }} {...lookOf(player.name, player.id)} />
                                ))}
                            </ul>
                        </section>
                    );
                })}
            </div>
        </BottomSheet>
    );
};

export default ClubSquadSheet;
