import { useState } from 'react';
import BottomSheet from './BottomSheet';
import PlayerListRow from './PlayerListRow';
import PlayerSearchField from './PlayerSearchField';
import { getAvailability, type AvailabilityMap } from '../utils/playerAvailability';
import { RECENT_MATCHES, type RecentStarts } from '../utils/appearances';
import { findByPlayerName, matchesPlayerSearch } from '../utils/playerIdentity';
import { describeSlot, fitsSlot } from '../utils/playerPosition';
import type { Player, PitchPlayers } from '../types';

interface PlayerSelectionModalProps {
    visible: boolean;
    squad: Player[];
    /** The place on the pitch being filled; players who play there are listed first. */
    slot?: string | null;
    activePitchPlayers: PitchPlayers;
    availability?: AvailabilityMap;
    /** Starts in the latest matches; without them the rows show shirt numbers. */
    recentStarts?: RecentStarts[] | null;
    onSelect: (player: Player) => void;
    onClose: () => void;
}

const PlayerSelectionModal = ({ visible, squad, slot, activePitchPlayers, availability, recentStarts, onSelect, onClose }: PlayerSelectionModalProps) => {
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
    const startsOf = (player: Player) => recentStarts ? findByPlayerName(recentStarts, player.name)?.starts ?? 0 : undefined;
    // A search is for one player, so it shows a single plain list.
    const suggested = slot && !searching
        ? squad
            .filter(player => fitsSlot(player, slot) && !isOnPitch(player))
            .sort((left, right) => (
                Number(cannotPlay(left)) - Number(cannotPlay(right))
                || (startsOf(right) ?? 0) - (startsOf(left) ?? 0)
            ))
        : [];
    const others = filteredPlayers.filter(player => !suggested.includes(player));

    const renderPlayer = (player: Player) => (
        <PlayerListRow
            key={player.id}
            player={player}
            availability={availability}
            starts={startsOf(player)}
            disabled={isOnPitch(player)}
            onClick={() => handleSelect(player)}
        />
    );

    const startsLabel = recentStarts && (
        <span className="shrink-0 text-xs text-[var(--app-muted)]" aria-hidden="true">Son {RECENT_MATCHES} maçta ilk 11</span>
    );

    return (
        <BottomSheet title="Oyuncu Seç" onClose={handleClose}>
            <PlayerSearchField value={playerSearch} onChange={setPlayerSearch} />
            {filteredPlayers.length === 0 && (
                <p className="py-6 text-center text-sm text-[var(--app-muted)]">Oyuncu bulunamadı</p>
            )}
            {suggested.length > 0 && (
                <section aria-labelledby="suggested-players-title" className="mb-3">
                    <div className="flex items-baseline justify-between gap-3 px-5 pb-1">
                        <h4 id="suggested-players-title" className="text-base font-bold text-[var(--app-text)]">{describeSlot(slot!)} için öneriler</h4>
                        {startsLabel}
                    </div>
                    {suggested.map(renderPlayer)}
                </section>
            )}
            {suggested.length > 0 && others.length > 0 && (
                <h4 className="border-t border-[var(--app-border)] px-5 pb-1 pt-4 text-base font-bold text-[var(--app-text)]">Diğer oyuncular</h4>
            )}
            {suggested.length === 0 && others.length > 0 && startsLabel && <p className="px-5 pb-1 text-right">{startsLabel}</p>}
            {others.map(renderPlayer)}
        </BottomSheet>
    );
};

export default PlayerSelectionModal;
