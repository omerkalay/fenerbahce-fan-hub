import { useState } from 'react';
import { Search } from 'lucide-react';
import BottomSheet from './BottomSheet';
import PlayerImage from './PlayerImage';
import { PlayerAvailabilityIcon, PlayerAvailabilityLabel } from './PlayerAvailabilityMark';
import { getAvailability, type AvailabilityMap } from '../utils/playerAvailability';
import { describePosition, describeSlot, fitsSlot } from '../utils/playerPosition';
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

    const normalizedSearch = playerSearch.trim().toLowerCase();
    const filteredPlayers = normalizedSearch
        ? squad.filter(player => {
            const nameMatch = player.name?.toLowerCase().includes(normalizedSearch);
            const numberMatch = String(player.number ?? '').includes(normalizedSearch);
            return nameMatch || numberMatch;
        })
        : squad;

    const isOnPitch = (player: Player) => Object.values(activePitchPlayers).some(p => p.id === player.id);
    const cannotPlay = (player: Player) => {
        const status = getAvailability(availability, player)?.status;
        return status === 'injured' || status === 'suspended';
    };
    // A search is for one player, so it shows a single plain list.
    const suggested = slot && !normalizedSearch
        ? squad
            .filter(player => fitsSlot(player, slot) && !isOnPitch(player))
            .sort((left, right) => Number(cannotPlay(left)) - Number(cannotPlay(right)))
        : [];
    const others = filteredPlayers.filter(player => !suggested.includes(player));

    const renderPlayer = (player: Player) => {
        const isAlreadyOnPitch = isOnPitch(player);
        const status = getAvailability(availability, player)?.status;
        return (
            <button
                key={player.id}
                type="button"
                onClick={() => handleSelect(player)}
                disabled={isAlreadyOnPitch}
                className="flex min-h-14 w-full items-center gap-3 px-5 py-2 text-left transition-colors hover:bg-[var(--app-wash)] active:bg-[var(--app-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-yellow-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
                <span className="relative shrink-0">
                    {status && <PlayerAvailabilityIcon status={status} className="-right-1 -top-0.5" />}
                    <span className={`block h-11 w-11 overflow-hidden rounded-full bg-slate-800 ${status ? 'opacity-60' : ''}`}>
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
                        {status ? <PlayerAvailabilityLabel status={status} /> : describePosition(player)}
                    </span>
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--app-muted)]">{player.number}</span>
            </button>
        );
    };

    return (
        <BottomSheet title="Oyuncu Seç" onClose={handleClose}>
            <div className="sticky top-0 z-30 bg-[var(--app-surface)] px-5 pb-3">
                <div className="flex h-11 items-center gap-3 rounded-full bg-[var(--app-wash-strong)] px-4">
                    <Search className="h-[18px] w-[18px] shrink-0 text-[var(--app-muted)]" aria-hidden="true" />
                    <input
                        type="text"
                        value={playerSearch}
                        onChange={(event) => setPlayerSearch(event.target.value)}
                        placeholder="İsim ya da forma no"
                        aria-label="Oyuncu ara"
                        className="min-w-0 flex-1 bg-transparent text-base text-[var(--app-text)] outline-none placeholder:text-[var(--app-muted)]"
                    />
                    {playerSearch && (
                        <button type="button" onClick={() => setPlayerSearch('')} className="shrink-0 text-[13px] font-semibold text-[var(--app-text-soft)]">
                            Temizle
                        </button>
                    )}
                </div>
            </div>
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
