import { useEffect, useRef } from 'react';
import { ArrowLeftRight, ChevronRight, Repeat2, Trash2, X } from 'lucide-react';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import ModalViewport from './ModalViewport';
import PlayerButton from './player/PlayerButton';
import PlayerImage from './PlayerImage';
import { PLAYER_PICKER_LAYER } from './modalLayers';
import type { Player } from '../types';

interface PlayerActionSheetProps {
    player: Player;
    onMove: () => void;
    onReplace: () => void;
    onRemove: () => void;
    onClose: () => void;
}

const ACTION = 'flex h-14 w-full items-center gap-4 px-5 text-left text-base font-semibold text-[var(--app-text)] transition-colors hover:bg-[var(--app-wash)] active:bg-[var(--app-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-yellow-400';

/** Opens from the bottom when a placed player is tapped on the pitch. */
const PlayerActionSheet = ({ player, onMove, onReplace, onRemove, onClose }: PlayerActionSheetProps) => {
    useBodyScrollLock(true);
    const sheetRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        sheetRef.current?.focus({ preventScroll: true });
    }, []);

    return (
        <ModalViewport
            onClose={onClose}
            className={`fixed inset-0 ${PLAYER_PICKER_LAYER} flex touch-none items-end justify-center bg-black/30 animate-fadeIn sm:items-center`}
            onClick={onClose}
        >
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="player-action-title"
                tabIndex={-1}
                className="w-full max-w-sm overflow-hidden rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] pb-2 shadow-2xl outline-none animate-slideUp"
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                    if (event.key !== 'Escape') return;
                    // The admin panel underneath also listens for Escape.
                    event.stopPropagation();
                    onClose();
                }}
            >
                <div className="flex items-center gap-3 py-3 pl-5 pr-3">
                    <PlayerButton name={player.name} playerId={player.id} className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="block h-11 w-11 shrink-0 overflow-hidden rounded-full bg-slate-800">
                            <PlayerImage
                                src={player.photo}
                                alt=""
                                className="h-full w-full object-cover"
                                fallback={<div className="flex h-full w-full items-center justify-center text-xs font-bold text-white">{player.number}</div>}
                            />
                        </span>
                        <span id="player-action-title" className="min-w-0 truncate text-lg font-bold text-[var(--app-text)]">{player.name}</span>
                        <ChevronRight className="h-5 w-5 shrink-0 text-[var(--app-muted)]" aria-hidden="true" />
                    </PlayerButton>
                    <button type="button" onClick={onClose} aria-label="Paneli kapat" className="rounded-full text-[var(--app-muted)]">
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
                <button type="button" onClick={onMove} className={ACTION}>
                    <ArrowLeftRight className="h-[22px] w-[22px] text-[var(--app-accent)]" aria-hidden="true" />
                    Yerini değiştir
                </button>
                <button type="button" onClick={onReplace} className={ACTION}>
                    <Repeat2 className="h-[22px] w-[22px] text-[var(--app-accent)]" aria-hidden="true" />
                    Başka oyuncu seç
                </button>
                <button type="button" onClick={onRemove} className={ACTION}>
                    <Trash2 className="h-[22px] w-[22px] text-[var(--app-accent)]" aria-hidden="true" />
                    Kaldır
                </button>
            </div>
        </ModalViewport>
    );
};

export default PlayerActionSheet;
