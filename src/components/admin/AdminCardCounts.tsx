import { ChevronDown } from 'lucide-react';
import type { AdminCardSummary } from '../../services/admin';
import { formatAdminTime } from '../../utils/adminTime';
import { ADMIN_BUTTON } from './AdminUi';

interface AdminCardCountsProps {
    cards: AdminCardSummary;
    busy: boolean;
    locked: boolean;
    onRefresh: () => Promise<void>;
    onAdjust: (playerKey: string, delta: number) => Promise<void>;
}

const stepButtonClass = 'flex h-9 w-9 items-center justify-center rounded-full bg-[var(--app-wash-strong)] text-lg font-bold text-white disabled:opacity-30';

/** League card counts read from ESPN, with a manual correction per player. */
const AdminCardCounts = ({ cards, busy, locked, onRefresh, onAdjust }: AdminCardCountsProps) => {
    const disabled = busy || locked;
    return (
        <details className="page-section group">
            <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                    <span className="block text-base font-bold text-white">Sarı kart sayıları</span>
                    <span className="block text-[13px] text-slate-400">
                        {cards.checkedAt ? `${cards.matchCount} lig maçı sayıldı, ${formatAdminTime(cards.checkedAt)}` : 'Henüz sayılmadı'}
                    </span>
                </span>
                <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-3 space-y-3">
                <p className="text-[13px] text-slate-400">
                    {locked ? 'Önce yukarıdaki listeyi kaydet.' : 'Yanlışsa + ve − ile düzelt, sitede hemen değişir.'}
                </p>
                {cards.incompleteMatches.length > 0 && (
                    <p className="text-[13px] text-amber-200">
                        Kartları eksik olabilecek maç: {cards.incompleteMatches.map((name) => name || 'Bilinmeyen rakip').join(', ')}
                    </p>
                )}
                {cards.players.length > 0 && (
                    <ul>
                        {cards.players.map((player) => (
                            <li key={player.playerKey} className="flex items-center gap-2 border-b border-white/5 py-1.5 last:border-0">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-white">{player.name}</p>
                                    {(player.reds > 0 || player.adjustment !== 0 || !player.inSquad) && (
                                        <p className="text-[13px] text-slate-400">
                                            {[
                                                player.reds > 0 ? `${player.reds} kırmızı` : '',
                                                player.adjustment !== 0 ? `elle ${player.adjustment > 0 ? '+' : ''}${player.adjustment}` : '',
                                                player.inSquad ? '' : 'kadroda bulunamadı'
                                            ].filter(Boolean).join(' · ')}
                                        </p>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    disabled={disabled || player.yellows === 0}
                                    onClick={() => void onAdjust(player.playerKey, player.adjustment - 1)}
                                    className={stepButtonClass}
                                    aria-label={`${player.name} sarı kart azalt`}
                                >−</button>
                                <span className="w-6 text-center text-sm font-black tabular-nums text-yellow-300" aria-label={`${player.name}: ${player.yellows} sarı kart`}>{player.yellows}</span>
                                <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => void onAdjust(player.playerKey, player.adjustment + 1)}
                                    className={stepButtonClass}
                                    aria-label={`${player.name} sarı kart artır`}
                                >+</button>
                            </li>
                        ))}
                    </ul>
                )}
                <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void onRefresh()}
                    className={ADMIN_BUTTON}
                >Yeniden say</button>
            </div>
        </details>
    );
};

export default AdminCardCounts;
