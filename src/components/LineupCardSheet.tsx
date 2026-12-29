import { useEffect, useState } from 'react';
import ShareCardSheet from './ShareCardSheet';
import { drawLineupCard } from '../utils/lineupCardImage';
import type { FormationName, PitchPlayers } from '../types';

interface LineupCardSheetProps {
    formation: FormationName;
    players: PitchPlayers;
    onClose: () => void;
}

/** The Kadro Kur lineup as a picture, ready to share. */
export default function LineupCardSheet({ formation, players, onClose }: LineupCardSheetProps) {
    // The lineup cannot change under the open window; the parent builds a new object on every render.
    const [lineup] = useState({ formation, players });
    const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        let url: string | null = null;
        drawLineupCard(lineup.formation, lineup.players).then((blob) => {
            if (!active) return;
            url = URL.createObjectURL(blob);
            setImage({ blob, url });
        }).catch((error) => {
            console.error('Lineup card could not be drawn:', error);
            if (active) setFailed(true);
        });
        return () => {
            active = false;
            if (url) URL.revokeObjectURL(url);
        };
    }, [lineup]);

    return (
        <ShareCardSheet
            title="Kadro kartı"
            image={image}
            failed={failed}
            fileName="fenerbahce-kadrom.png"
            alt={`${formation} kadro kartı`}
            text={`Benim ${formation} kadrom! 💛💙`}
            onClose={onClose}
        />
    );
}
