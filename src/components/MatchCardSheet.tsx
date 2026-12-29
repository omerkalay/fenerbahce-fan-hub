import ShareCardSheet from './ShareCardSheet';
import { useMatchCard, type MatchCardRequest } from '../hooks/useMatchCard';

interface MatchCardSheetProps extends MatchCardRequest {
    onClose: () => void;
}

/** The full-time card, ready to share. */
export default function MatchCardSheet({ onClose, ...request }: MatchCardSheetProps) {
    const { image, failed } = useMatchCard(request);
    const title = image
        ? `${image.card.home.name} ${image.card.home.score}-${image.card.away.score} ${image.card.away.name}`
        : '';

    return (
        <ShareCardSheet
            title="Maç kartı"
            image={image}
            failed={failed}
            fileName="fenerbahce-mac-karti.png"
            alt={`${title} maç kartı`}
            text={title}
            note={image && !image.card.prediction && (
                <p className="mt-3 text-center text-xs text-slate-400">Skor tahmini yaptığın maçlarda tahminin de kartta görünür.</p>
            )}
            onClose={onClose}
        />
    );
}
