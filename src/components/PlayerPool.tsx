import PlayerImage from './PlayerImage';
import { PlayerAvailabilityIcon, PlayerAvailabilityLabel } from './PlayerAvailabilityMark';
import { getAvailability, type AvailabilityMap } from '../utils/playerAvailability';
import { describePosition } from '../utils/playerPosition';
import type { Player } from '../types';

interface PlayerPoolProps {
    squad: Player[];
    loading: boolean;
    isTouchDevice: boolean;
    availability?: AvailabilityMap;
    onDragStart: (e: React.DragEvent<HTMLDivElement>, player: Player) => void;
}

const PlayerPool = ({ squad, loading, isTouchDevice, availability, onDragStart }: PlayerPoolProps) => {
    return (
        <div className="flex flex-col">
            <h3 className="text-sm font-bold text-slate-400 mb-2 px-2 uppercase tracking-wider">Oyuncular</h3>
            <div className="px-2 pb-[calc(7rem+env(safe-area-inset-bottom))] touch-pan-y">
                <div className="grid grid-cols-4 gap-2">
                    {loading ? (
                        <div className="col-span-4 text-center text-slate-500 py-4">Yükleniyor...</div>
                    ) : (
                        squad.map(player => {
                            const status = getAvailability(availability, player)?.status;
                            return (
                            <div
                                key={player.id}
                                draggable={!isTouchDevice}
                                onDragStart={(e) => onDragStart(e, player)}
                                className="rounded-lg p-2 flex flex-col items-center gap-1 cursor-move active:scale-95 transition-transform bg-slate-900/75 border border-white/10 shadow-lg hover:bg-slate-800/80"
                            >
                                <div className="relative pointer-events-none">
                                    {status && <PlayerAvailabilityIcon status={status} className="-right-1.5 -top-0.5" />}
                                    <div className={`w-10 h-10 rounded-full bg-slate-800 overflow-hidden border border-white/10 ${status ? 'opacity-60' : ''}`}>
                                        <PlayerImage
                                            src={player.photo}
                                            alt={player.name}
                                            className="w-full h-full object-cover"
                                            draggable="false"
                                            fallback={
                                            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-slate-500">
                                                {player.number}
                                            </div>
                                            }
                                        />
                                    </div>
                                </div>
                                <span className="text-[9px] text-center leading-tight line-clamp-2 h-6 flex items-center pointer-events-none">
                                    {player.name.split(' ').slice(-1)[0]}
                                </span>
                                {status ? <PlayerAvailabilityLabel status={status} /> : (
                                    <span className="text-[8px] text-slate-500 bg-slate-900/50 px-1.5 rounded pointer-events-none">
                                        {describePosition(player)}
                                    </span>
                                )}
                            </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
};

export default PlayerPool;
