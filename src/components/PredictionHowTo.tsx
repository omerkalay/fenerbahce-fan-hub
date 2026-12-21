import { useId, useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';

const RULES = [
    'Ana ekrandaki Skor Tahmini kartından Fenerbahçe\'nin Süper Lig ve Avrupa maçlarının skorunu tahmin et.',
    'Maç başlayana kadar tahminini istediğin kadar değiştirebilirsin. İlk düdükle tahminler kilitlenir.',
    'Tam skoru bilirsen 3 puan, sadece sonucu (galibiyet, beraberlik ya da mağlubiyet) bilirsen 1 puan alırsın.',
    'Puanlar maç bitince otomatik eklenir. Eşitlikte daha çok tam skor bilen, o da eşitse daha az maç oynayan öne geçer.',
    'Sezon tablosunun yanında her ay sıfırdan başlayan bir aylık tablo var. Seriler ve rozetler sezon boyunca birikir.',
    'Bildirim ayarlarından tahmin hatırlatmasını açarsan, tahmin yapmadığın maçlardan 1,5 saat önce haber veririz.'
];

interface PredictionHowToProps {
    compact?: boolean;
}

/** A short, collapsible explanation of how the prediction league works. */
const PredictionHowTo = ({ compact = false }: PredictionHowToProps) => {
    const [open, setOpen] = useState(false);
    const panelId = useId();

    return (
        <div className={compact ? '' : 'glass-panel rounded-2xl px-4 py-3'}>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                aria-controls={panelId}
                className="flex min-h-9 w-full items-center gap-2 text-left text-xs font-semibold text-slate-300 transition-colors hover:text-yellow-300"
            >
                <HelpCircle className="h-4 w-4 shrink-0 text-yellow-400" />
                <span className="flex-1">Nasıl oynanır?</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <ol id={panelId} className="mt-2 space-y-1.5 pb-1">
                    {RULES.map((rule, index) => (
                        <li key={rule} className="flex gap-2 text-[11px] leading-relaxed text-slate-400">
                            <span className="w-4 shrink-0 text-right font-black text-yellow-400">{index + 1}.</span>
                            <span>{rule}</span>
                        </li>
                    ))}
                </ol>
            )}
        </div>
    );
};

export default PredictionHowTo;
