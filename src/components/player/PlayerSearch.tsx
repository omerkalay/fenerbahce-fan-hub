import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { usePlayerSheet } from '../../contexts/playerSheetContextDef';
import { fetchPlayerDirectory } from '../../services/api';
import { buildAvailabilityMap } from '../../utils/playerAvailability';
import { matchesPlayerSearch } from '../../utils/playerIdentity';
import { groupByPosition } from '../../utils/playerPosition';
import type { Player, PlayerStatusEntry } from '../../types';
import BottomSheet from '../BottomSheet';
import PlayerListRow from '../PlayerListRow';
import PlayerSearchField from '../PlayerSearchField';

const Message = ({ children }: { children: string }) => (
    <p className="py-6 text-center text-sm text-[var(--app-muted)]">{children}</p>
);

const PlayerSearchSheet = ({ statuses, onClose }: { statuses: PlayerStatusEntry[]; onClose: () => void }) => {
    const openPlayer = usePlayerSheet();
    const [players, setPlayers] = useState<Player[] | null>(null);
    const [search, setSearch] = useState('');
    const availability = useMemo(() => buildAvailabilityMap(statuses), [statuses]);

    useEffect(() => {
        let active = true;
        fetchPlayerDirectory().then(
            (directory) => active && setPlayers(directory),
            (error) => {
                console.error('Squad could not be loaded:', error);
                if (active) setPlayers([]);
            }
        );
        return () => {
            active = false;
        };
    }, []);

    const renderPlayer = (player: Player) => (
        <PlayerListRow
            key={player.id}
            player={player}
            availability={player.former ? undefined : availability}
            onClick={() => openPlayer?.({ name: player.name, playerId: player.id })}
        />
    );
    const renderList = () => {
        if (!players) return <Message>Yükleniyor</Message>;
        if (players.length === 0) return <Message>Oyuncular yüklenemedi. Biraz sonra tekrar dene.</Message>;
        // Former players only turn up when they are searched for.
        if (!search.trim()) {
            return groupByPosition(players.filter((player) => !player.former)).map((group) => (
                <section key={group.title} className="mb-3">
                    <h3 className="px-5 pb-1 text-base font-bold text-[var(--app-text)]">{group.title}</h3>
                    {group.players.map(renderPlayer)}
                </section>
            ));
        }
        const found = players
            .filter((player) => matchesPlayerSearch(player, search))
            .sort((left, right) => Number(Boolean(left.former)) - Number(Boolean(right.former)));
        return found.length > 0 ? found.map(renderPlayer) : <Message>Oyuncu bulunamadı</Message>;
    };

    return (
        <BottomSheet title="Oyuncular" onClose={onClose}>
            <PlayerSearchField value={search} onChange={setSearch} />
            {renderList()}
        </BottomSheet>
    );
};

/** Opens the squad, where any player's page can be found by name or shirt number. */
const PlayerSearch = ({ statuses }: { statuses: PlayerStatusEntry[] }) => {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpen(true)}
                className="flex h-10 min-w-0 flex-1 items-center gap-3 rounded-full bg-white/10 px-4 text-left text-sm text-slate-300 transition-colors hover:bg-white/15"
            >
                <Search className="h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden="true" />
                Oyuncu ara
            </button>
            {open && <PlayerSearchSheet statuses={statuses} onClose={() => setOpen(false)} />}
        </>
    );
};

export default PlayerSearch;
