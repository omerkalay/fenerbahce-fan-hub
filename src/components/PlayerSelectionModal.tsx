import { useState } from 'react';
import BottomSheet from './BottomSheet';
import PlayerListRow from './PlayerListRow';
import PlayerSearchField from './PlayerSearchField';
import { getAvailability, type AvailabilityMap } from '../utils/playerAvailability';
import { matchesPlayerSearch } from '../utils/playerIdentity';
import { describeSlot, fitsSlot } from '../utils/playerPosition';
import type { Player, PitchPlayers } from '../types';

interface PlayerSelectionModalProps {
    visible: boolean;
    squad: Player[];
    /** The place on the pitch being filled; players who play there are listed first. */
    slot?: string | null;
    activePitchPlayers: PitchPlayers;
    availability?: AvailabilityMap;
    onSelect: (player: Player) => void;
    onClose: () => void;
}

const PlayerSelectionModal = ({ visible, squad, slot, activePitchPlayers, availability, onSelect, onClose }: PlayerSelectionModalProps) => {
    const [playerSearch, setPlayerSearch] = useState<string>('');

    if (!visible) return null;

    const handleClose = () => {
        setPlayerSearch('');
        onClose();
    };

    const handleSelect = (player: Player) => {
        setPlayerSearch('');
        onSelect(player);
    };

    const searching = playerSearch.trim() !== '';
    const filteredPlayers = squad.filter((player) => matchesPlayerSearch(player, playerSearch));

    const isOnPitch = (player: Player) => Object.values(activePitchPlayers).some(p => p.id === player.id);
    const cannotPlay = (player: Player) => {
        const status = getAvailability(availability, player)?.status;
        return status === 'injured' || status === 'suspended';
    };
    // A search is for one player, so it shows a single plain list.
    const suggested = slot && !searching
        ? squad
            .filter(player => fitsSlot(player, slot) && !isOnPitch(player))
            .sort((left, right) => Number(cannotPlay(left)) - Number(cannotPlay(right)))
        : [];
    const others = filteredPlayers.filter(player => !suggested.includes(player));

    const renderPlayer = (player: Player) => (
        <PlayerListRow
            key={player.id}
            player={player}
            availability={availability}
            disabled={isOnPitch(player)}
            onClick={() => handleSelect(player)}
        />
    );

    return (
        <BottomSheet title="Oyuncu Seç" onClose={handleClose}>
            <PlayerSearchField value={playerSearch} onChange={setPlayerSearch} />
            {filteredPlayers.length === 0 && (
                <p className="py-6 text-center text-sm text-[var(--app-muted)]">Oyuncu bulunamadı</p>
            )}
            {suggested.length > 0 && (
                <section aria-labelledby="suggested-players-title" className="mb-3">
                    <h4 id="suggested-players-title" className="px-5 pb-1 text-sm font-bold text-[var(--app-text)]">{describeSlot(slot!)} için öneriler</h4>
                    {suggested.map(renderPlayer)}
                </section>
            )}
            {suggested.length > 0 && others.length > 0 && (
                <h4 className="border-t border-[var(--app-border)] px-5 pb-1 pt-4 text-sm font-bold text-[var(--app-text)]">Diğer oyuncular</h4>
            )}
            {others.map(renderPlayer)}
        </BottomSheet>
    );
};

export default PlayerSelectionModal;
