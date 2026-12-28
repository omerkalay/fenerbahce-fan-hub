import { useState } from 'react';
import type { SharedPlayer } from '../types';
import { localizePlayerName } from '../utils/playerDisplay';

const COLLAPSED_COUNT = 8;

/** Players who wore both Fenerbahçe's and the next opponent's shirt. */
const SharedPlayerList = ({ players, opponentName }: { players: SharedPlayer[]; opponentName: string }) => {
    const [showAll, setShowAll] = useState(false);
    const hasPlaying = players.some((player) => player.playsFor);
    const visible = showAll ? players : players.slice(0, COLLAPSED_COUNT);

    return (
        <div>
            <h3 className="text-[15px] font-bold text-[var(--app-text)]">İki formayı da giyenler</h3>
            <p className="mt-0.5 text-[13px] text-[var(--app-muted)]">{players.length} oyuncu, {hasPlaying ? 'şu an oynayanlar' : 'en tanınanlar'} üstte</p>
            <p className="mt-3 flex justify-end gap-3 pb-1.5 text-xs text-[var(--app-muted)]" aria-hidden="true">
                <span className="w-[5.5rem] text-right">Fenerbahçe</span>
                <span className="w-[5.5rem] truncate text-right">{opponentName}</span>
            </p>
            <ul>
                {visible.map((player) => (
                    <li key={`${player.name}-${player.fenerbahceYears}`} className="flex min-h-12 items-center gap-3 border-t border-[var(--app-border)] py-2">
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-[var(--app-text)]">{localizePlayerName(player.name)}</span>
                            {player.playsFor && <span className="block text-xs text-[var(--app-muted)]">{player.playsFor === 'fenerbahce' ? 'Şu an bizde' : 'Şu an rakipte'}</span>}
                        </span>
                        <span className="w-[5.5rem] shrink-0 text-right text-[13px] tabular-nums text-yellow-400">
                            <span className="sr-only">Fenerbahçe </span>{player.fenerbahceYears || (player.playsFor === 'fenerbahce' ? 'şu an' : 'eskiden')}
                        </span>
                        <span className="w-[5.5rem] shrink-0 text-right text-[13px] tabular-nums text-[var(--app-text-soft)]">
                            <span className="sr-only">{opponentName} </span>{player.opponentYears || (player.playsFor === 'opponent' ? 'şu an' : 'eskiden')}
                        </span>
                    </li>
                ))}
            </ul>
            {!showAll && players.length > COLLAPSED_COUNT && (
                <button type="button" onClick={() => setShowAll(true)} className="min-h-11 w-full text-sm font-bold text-yellow-400">
                    Tümünü göster
                </button>
            )}
        </div>
    );
};

export default SharedPlayerList;
