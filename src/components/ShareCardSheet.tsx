import { useMemo, type ReactNode } from 'react';
import { Download, Share2 } from 'lucide-react';
import BottomSheet from './BottomSheet';
import { isAppleTouch } from '../utils/windowExit';

const SITE_URL = 'https://omerkalay.com/fenerbahce-fan-hub/';

interface ShareCardSheetProps {
    title: string;
    image: { blob: Blob; url: string } | null;
    failed: boolean;
    fileName: string;
    alt: string;
    /** Sent beside the picture where that works; the site's address follows it. */
    text: string;
    note?: ReactNode;
    onClose: () => void;
}

/** Shows a drawn card and hands it to WhatsApp, X or any other app. */
export default function ShareCardSheet({ title, image, failed, fileName, alt, text, note, onClose }: ShareCardSheetProps) {
    const file = useMemo(
        () => (image ? new File([image.blob], fileName, { type: 'image/png' }) : null),
        [fileName, image]
    );
    const canShare = Boolean(file && navigator.canShare?.({ files: [file] }));

    const share = async () => {
        if (!file) return;
        try {
            // An iPhone can drop the picture when text comes with it; the card carries the address itself.
            await navigator.share(isAppleTouch() ? { files: [file] } : { text: `${text}\n${SITE_URL}`, files: [file] });
        } catch (error) {
            // Closing the phone's share menu also lands here.
            if ((error as Error).name !== 'AbortError') console.error('Card sharing failed:', error);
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
        <BottomSheet title={title} onClose={onClose}>
            <div className="px-5 pb-2">
                <div className={`mx-auto w-full max-w-[min(20rem,48dvh)] overflow-hidden rounded-2xl border border-white/10 bg-white/5 ${image ? '' : 'aspect-[4/5]'}`}>
                    {image && <img src={image.url} alt={alt} className="block w-full" />}
                    {!image && (
                        <p role="status" className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-400">
                            {failed ? 'Kart hazırlanamadı. Kapatıp yeniden dene.' : 'Kart hazırlanıyor...'}
                        </p>
                    )}
                </div>
                {note}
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
