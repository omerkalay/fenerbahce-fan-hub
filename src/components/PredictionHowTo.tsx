import { useId, useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';

const SECTIONS = [
    {
        title: 'Skor Tahmini',
        rules: [
            'Skor Tahmini kartından (ana ekranda ve Tahmin Ligi\'nde) Fenerbahçe\'nin Süper Lig, Avrupa, Türkiye Kupası ve Süper Kupa maçlarının skorunu tahmin et.',
            'Maç başlayana kadar istediğin kadar değiştirebilirsin, ilk düdükle tahminler kilitlenir.',
            '90 dakika ve duraklamalar sayılır. Uzatma golleri ve penaltı atışları tahminini etkilemez.',
            'Tam skoru bilirsen 3 puan, sadece sonucu (galibiyet, beraberlik ya da mağlubiyet) bilirsen 1 puan alırsın.'
        ]
    },
    {
        title: 'İlk 11 Tahmini',
        rules: [
            'Kadro Kur sekmesinde 11 oyuncuyu sahaya diz ve "İlk 11 tahmini olarak kaydet"e bas. Süper Lig ve Avrupa maçlarında açılır.',
            'Tahminler maçtan 75 dakika önce, ilk 11 daha erken açıklanırsa o anda kilitlenir.',
            'İlk 11\'de olan her oyuncu 1 puan. Mevki önemli değil. 9 ya da 10 doğruya +2, 11\'de 11\'e +5 bonus.'
        ]
    },
    {
        title: 'Sezon Sonu Tahmini',
        rules: [
            'Fenerbahçe\'nin ligi kaçıncı bitireceğini tahmin et. Sezonda iki kez açılır: 20 Eylül\'de ve 15 Şubat\'ta, transfer dönemleri kapandıktan sonra.',
            'Her biri iki hafta açık kalır, bu sürede tahminini istediğin kadar değiştirebilirsin.',
            'Eylülde doğru sıra 20, bir sıra farkla 8 puan. Şubatta sezonun çoğu bittiği için doğru sıra 10, bir sıra farkla 4 puan.',
            'İkisine de katılırsan ikisinden de puan alırsın. Puanlar lig bitince Genel tabloya eklenir.'
        ]
    },
    {
        title: 'Tablolar',
        rules: [
            'Skor ve İlk 11 tablolarında kendi puanları görünür. Genel tabloda skor puanına İlk 11 puanının yarısı eklenir, böylece iki oyun dengeli kalır.',
            'Puanlar maç bitince otomatik eklenir. Sezon tablosunun yanında her ay sıfırdan başlayan aylık tablo var.',
            'Tabloda bir isme dokununca o taraftarın sezon özeti ve rozetleri açılır. Tek tek tahminler orada görünmez, onları sahibi ve site yöneticisi görür.',
            'Rozetler: sezon rozetleri her sezon sıfırlanır, kariyer rozetleri bütün sezonlar boyunca birikir.',
            'Bildirim ayarlarından tahmin hatırlatmasını açarsan, tahmin yapmadığın maçlardan 1,5 saat önce haber alırsın.'
        ]
    }
];

interface PredictionHowToProps {
    compact?: boolean;
}

/** A short, collapsible explanation of how the prediction league works. */
const PredictionHowTo = ({ compact = false }: PredictionHowToProps) => {
    const [open, setOpen] = useState(false);
    const panelId = useId();

    return (
        <div className={compact ? '' : 'page-section !py-3'}>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                aria-controls={panelId}
                className="flex min-h-9 w-full items-center gap-2 text-left text-sm font-semibold text-slate-300 transition-colors hover:text-yellow-300"
            >
                <HelpCircle className="h-4 w-4 shrink-0 text-yellow-400" />
                <span className="flex-1">Nasıl oynanır?</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div id={panelId} className="mt-2 space-y-3 pb-1">
                    {SECTIONS.map((section) => (
                        <div key={section.title}>
                            <p className="mb-1 text-sm font-bold text-yellow-400">{section.title}</p>
                            <ul className="space-y-1.5">
                                {section.rules.map((rule) => (
                                    <li key={rule} className="flex gap-2 text-xs leading-relaxed text-slate-400">
                                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-yellow-400/70" aria-hidden="true" />
                                        <span>{rule}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default PredictionHowTo;
