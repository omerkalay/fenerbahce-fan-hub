import { useMemo } from 'react';
import { Download, Share2 } from 'lucide-react';
import BottomSheet from './BottomSheet';
import { useMatchCard, type MatchCardRequest } from '../hooks/useMatchCard';
import { isAppleTouch } from '../utils/windowExit';

const SITE_URL = 'https://omerkalay.com/fenerbahce-fan-hub/';

interface MatchCardSheetProps extends MatchCardRequest {
    onClose: () => void;
}

/** Shows the full-time card and hands it to WhatsApp, X or any other app. */
export default function MatchCardSheet({ onClose, ...request }: MatchCardSheetProps) {
    const { image, failed } = useMatchCard(request);
    const file = useMemo(
        () => (image ? new File([image.blob], 'fenerbahce-mac-karti.png', { type: 'image/png' }) : null),
        [image]
    );
    const canShare = Boolean(file && navigator.canShare?.({ files: [file] }));
    const title = image
        ? `${image.card.home.name} ${image.card.home.score}-${image.card.away.score} ${image.card.away.name}`
        : '';

    const share = async () => {
        if (!file) return;
        try {
            // An iPhone can drop the picture when text comes with it; the card carries the address itself.
            await navigator.share(isAppleTouch() ? { files: [file] } : { text: `${title}\n${SITE_URL}`, files: [file] });
        } catch (error) {
            // Closing the phone's share menu also lands here.
            if ((error as Error).name !== 'AbortError') console.error('Match card sharing failed:', error);
        }
    };

    const download = () => {
        if (!image || !file) return;
        const link = document.createElement('a');
        link.href = image.url;
        link.download = file.name;
        link.click();
    };

    return (
        <BottomSheet title="Maç kartı" onClose={onClose}>
            <div className="px-5 pb-2">
                <div className={`mx-auto w-full max-w-[min(20rem,48dvh)] overflow-hidden rounded-2xl border border-white/10 bg-white/5 ${image ? '' : 'aspect-[4/5]'}`}>
                    {image && <img src={image.url} alt={`${title} maç kartı`} className="block w-full" />}
                    {!image && (
                        <p role="status" className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-400">
                            {failed ? 'Kart hazırlanamadı. Kapatıp yeniden dene.' : 'Kart hazırlanıyor...'}
                        </p>
                    )}
                </div>
                {image && !image.card.prediction && (
                    <p className="mt-3 text-center text-xs text-slate-400">Skor tahmini yaptığın maçlarda tahminin de kartta görünür.</p>
                )}
                <div className="mt-4 flex gap-2">
                    {canShare && (
                        <button
                            type="button"
                            onClick={() => void share()}
                            className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-yellow-400 text-sm font-bold text-black transition-colors hover:bg-yellow-300"
                        >
                            <Share2 className="h-[18px] w-[18px]" aria-hidden="true" />
                            Paylaş
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={download}
                        disabled={!image}
                        aria-label="Kartı indir"
                        className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl text-sm font-bold transition-colors disabled:opacity-40 ${canShare ? 'w-12 bg-white/10 text-white hover:bg-white/15' : 'flex-1 bg-yellow-400 text-black hover:bg-yellow-300'}`}
                    >
                        <Download className="h-[18px] w-[18px]" aria-hidden="true" />
                        {!canShare && 'Kartı indir'}
                    </button>
                </div>
            </div>
        </BottomSheet>
    );
}
