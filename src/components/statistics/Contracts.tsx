import { useEffect, useState } from 'react';
import { useShowMore } from '../../hooks/useShowMore';
import { fetchPlayerDirectory } from '../../services/api';
import type { Player } from '../../types';
import { canTalkToOthers, formatContractEnd, listContracts } from '../../utils/contracts';
import { localizePlayerName } from '../../utils/playerDisplay';
import { describePosition } from '../../utils/playerPosition';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import PlayerButton from '../player/PlayerButton';
import ShowMoreButton from '../ShowMoreButton';
import PlayerAvatar from './PlayerAvatar';

const COLLAPSED_COUNT = 3;

/** When the players' contracts end, those of this season first. */
const Contracts = () => {
    const [directory, setDirectory] = useState<Player[]>([]);
    const showMore = useShowMore();

    useEffect(() => {
        let active = true;
        fetchPlayerDirectory().then((players) => active && setDirectory(players), () => undefined);
        return () => { active = false; };
    }, []);

    const season = getCurrentSeasonStartYear();
    const { players, ending } = listContracts(directory, season);
    if (players.length === 0) return null;

    const note = ending.length === 0
        ? 'Bu sezon sonunda biten sözleşme yok'
        : `${ending.length} oyuncunun sözleşmesi bu sezon sonunda bitiyor. ${canTalkToOthers(season) ? 'Başka kulüplerle görüşebilirler.' : '1 Ocak’tan sonra başka kulüplerle görüşebilirler.'}`;

    return (
        <section className="page-section" aria-label="Sözleşmeler">
            <h3 className="text-base font-bold text-white">Sözleşmeler</h3>
            <p className="mt-0.5 text-xs text-slate-400">{note}</p>
            <ul className="mt-1">
                {players.slice(0, showMore.expanded ? undefined : COLLAPSED_COUNT).map((player) => (
                    <li key={player.id} className="border-b border-white/5 last:border-0">
                        <PlayerButton name={player.name} playerId={player.id} className="flex w-full items-center gap-3 py-3 text-left">
                            <PlayerAvatar name={player.name} photo={player.photo} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-white">{localizePlayerName(player.name)}</span>
                                <span className="block truncate text-xs text-[var(--app-muted)]">{describePosition(player)}</span>
                            </span>
                            <span className={`shrink-0 text-sm font-bold tabular-nums ${ending.includes(player) ? 'text-yellow-400' : 'text-white'}`}>{formatContractEnd(player.contractUntil)}</span>
                        </PlayerButton>
                    </li>
                ))}
            </ul>
            {players.length > COLLAPSED_COUNT && <ShowMoreButton {...showMore} />}
        </section>
    );
};

export default Contracts;
