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
        <section className="page-section mt-5 touch-pan-y pb-[calc(7rem+env(safe-area-inset-bottom))]">
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-white">Oyuncular</h3>
                <p className="text-xs text-slate-400">Tutup sahaya sürükle</p>
            </div>
            {loading ? (
                <p className="py-6 text-center text-sm text-slate-400">Yükleniyor...</p>
            ) : (
                <div className="mt-3 grid grid-cols-4 gap-x-1 gap-y-2">
                    {squad.map(player => {
                        const entry = getAvailability(availability, player);
                        return (
                            <div
                                key={player.id}
                                draggable={!isTouchDevice}
                                onDragStart={(e) => onDragStart(e, player)}
                                title={player.name}
                                className="flex min-w-0 cursor-grab flex-col items-center rounded-xl px-1 py-2 text-center large:px-0 transition-colors hover:bg-white/5 active:cursor-grabbing"
                            >
                                <div className="pointer-events-none relative">
                                    {entry && <PlayerAvailabilityIcon entry={entry} className="-right-1 -top-0.5" />}
                                    <div className={`h-12 w-12 overflow-hidden rounded-full bg-slate-800 ${entry ? 'opacity-60' : ''}`}>
                                        <PlayerImage
                                            src={player.photo}
                                            alt=""
                                            className="h-full w-full object-cover"
                                            draggable="false"
                                            fallback={
                                                <div className="flex h-full w-full items-center justify-center text-xs font-bold text-slate-400">
                                                    {player.number}
                                                </div>
                                            }
                                        />
                                    </div>
                                </div>
                                <span className="pointer-events-none mt-2 w-full truncate text-sm font-semibold text-white large:text-[0.8125rem] large:max-[389px]:text-xs">
                                    {player.name.split(' ').slice(-1)[0]}
                                </span>
                                <span className="pointer-events-none mt-0.5 w-full truncate text-xs text-slate-400">
                                    {entry ? <PlayerAvailabilityLabel entry={entry} /> : describePosition(player)}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
};

export default PlayerPool;
