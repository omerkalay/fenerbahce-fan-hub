import type { AdminCardSummary } from '../../services/admin';

interface AdminCardCountsProps {
    cards: AdminCardSummary;
    busy: boolean;
    locked: boolean;
    onRefresh: () => Promise<void>;
    onAdjust: (playerKey: string, delta: number) => Promise<void>;
}

const formatCheckedAt = (timestamp: number) => new Date(timestamp).toLocaleString('tr-TR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul'
});

const stepButtonClass = 'flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-lg font-bold text-white disabled:opacity-30';

/** League card counts read from ESPN, with a manual correction per player. */
const AdminCardCounts = ({ cards, busy, locked, onRefresh, onAdjust }: AdminCardCountsProps) => {
    const disabled = busy || locked;
    return (
        <details className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <summary className="cursor-pointer text-sm font-bold text-white">
                Lig kart sayımı
                <span className="ml-2 text-xs font-normal text-slate-400">
                    {cards.checkedAt ? `${cards.matchCount} maç · ${formatCheckedAt(cards.checkedAt)}` : 'Henüz sayılmadı'}
                </span>
            </summary>
            <div className="mt-3 space-y-3">
                <p className="text-[11px] leading-relaxed text-slate-400">
                    Sayım yanlışsa + ve − ile düzelt. Düzeltme hemen canlı listeye yansır ve sonraki maçlarda korunur.
                    {locked && ' Önce kaydedilmemiş değişikliklerini kaydet.'}
                </p>
                {cards.incompleteMatches.length > 0 && (
                    <p className="text-[11px] text-amber-200">
                        ESPN'de kart bilgisi eksik olabilecek maç: {cards.incompleteMatches.map((name) => name || 'Bilinmeyen rakip').join(', ')}
                    </p>
                )}
                {cards.players.length > 0 && (
                    <ul>
                        {cards.players.map((player) => (
                            <li key={player.playerKey} className="flex items-center gap-2 border-b border-white/5 py-1.5 last:border-0">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-white">{player.name}</p>
                                    {(player.reds > 0 || player.adjustment !== 0 || !player.inSquad) && (
                                        <p className="text-[11px] text-slate-400">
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
                    className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-40"
                >Kartları şimdi say</button>
            </div>
        </details>
    );
};

export default AdminCardCounts;
