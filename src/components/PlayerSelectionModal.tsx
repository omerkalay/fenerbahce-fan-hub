import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import { useState } from 'react';
import PlayerImage from './PlayerImage';
import { PlayerAvailabilityIcon, PlayerAvailabilityLabel } from './PlayerAvailabilityMark';
import { getAvailability, type AvailabilityMap } from '../utils/playerAvailability';
import { PLAYER_PICKER_LAYER } from './modalLayers';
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
                onClick={() => handleSelect(player)}
                disabled={isAlreadyOnPitch}
                className={`rounded-lg p-2 flex flex-col items-center gap-1 transition-all bg-slate-900/75 border border-white/10 shadow-lg ${isAlreadyOnPitch
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:bg-white/10 hover:border-white/20 cursor-pointer'
                    }`}
            >
                <div className="relative">
                    {status && <PlayerAvailabilityIcon status={status} className="-right-1 -top-0.5" />}
                    <div className={`w-12 h-12 rounded-full bg-slate-800 overflow-hidden border border-white/10 ${status ? 'opacity-60' : ''}`}>
                        <PlayerImage
                            src={player.photo}
                            alt={player.name}
                            className="w-full h-full object-cover"
                            fallback={
                            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-slate-500">
                                {player.number}
                            </div>
                            }
                        />
                    </div>
                </div>
                <span className="text-[9px] text-center leading-tight line-clamp-2 h-6 flex items-center">
                    {player.name.split(' ').slice(-1)[0]}
                </span>
                {status ? <PlayerAvailabilityLabel status={status} /> : (
                    <span className="text-[8px] text-slate-500 bg-slate-900/50 px-1.5 rounded">
                        {describePosition(player)}
                    </span>
                )}
            </button>
        );
    };

    return (
        <ModalViewport
            className={`fixed inset-0 ${PLAYER_PICKER_LAYER} flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="player-selection-title"
            onClick={handleClose}
        >
            <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6 shadow-2xl w-full max-w-sm max-h-[75vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-between items-center mb-4 gap-3">
                    <div className="flex-1">
                        <h3 id="player-selection-title" className="text-lg font-bold text-white">Oyuncu Seç</h3>
                        <div className="mt-3 relative">
                            <input
                                type="text"
                                value={playerSearch}
                                onChange={(e) => setPlayerSearch(e.target.value)}
                                placeholder="İsim ya da forma no ile ara..."
                                className="w-full bg-slate-900/60 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-yellow-400"
                            />
                            {playerSearch && (
                                <button
                                    onClick={() => setPlayerSearch('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                                >
                                    Temizle
                                </button>
                            )}
                        </div>
                    </div>
                    <CloseButton onClick={handleClose} label="Oyuncu seçimini kapat" className="-mr-2" />
                </div>
                <div className="flex-1 overflow-y-auto no-scrollbar overscroll-contain [-webkit-overflow-scrolling:touch]">
                    {filteredPlayers.length === 0 && (
                        <p className="text-center text-slate-500 text-xs py-6">Oyuncu bulunamadı</p>
                    )}
                    {suggested.length > 0 && (
                        <section aria-labelledby="suggested-players-title" className="mb-5">
                            <h4 id="suggested-players-title" className="mb-2 text-sm font-semibold text-white">{describeSlot(slot!)} için öneriler</h4>
                            <div className="grid grid-cols-3 gap-2">{suggested.map(renderPlayer)}</div>
                        </section>
                    )}
                    {suggested.length > 0 && others.length > 0 && (
                        <h4 className="mb-2 text-sm font-semibold text-slate-400">Diğer oyuncular</h4>
                    )}
                    <div className="grid grid-cols-3 gap-2">{others.map(renderPlayer)}</div>
                </div>
            </div>
        </ModalViewport>
    );
};

export default PlayerSelectionModal;
