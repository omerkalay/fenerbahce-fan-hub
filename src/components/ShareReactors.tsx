import { useEffect, useRef, useState } from 'react';
import { useSwipeDownToClose } from '../hooks/useSwipeDownToClose';
import { fetchAdminShareReactions, type AdminShareReactor } from '../services/admin';
import { toReactionEmoji } from '../utils/shareReactions';
import PlayerImage from './PlayerImage';

interface ShareReactorsProps {
    shareId: string;
    /** Moves with every reaction, so that an open list stays up to date. */
    version: string;
    onClose: () => void;
}

/** Admin-only sheet of a share: who gave which reaction. */
const ShareReactors = ({ shareId, version, onClose }: ShareReactorsProps) => {
    const sheetRef = useRef<HTMLDivElement>(null);
    const [people, setPeople] = useState<AdminShareReactor[] | null>(null);
    const [failed, setFailed] = useState(false);

    useSwipeDownToClose(sheetRef, onClose, false);

    useEffect(() => {
        sheetRef.current?.focus();
    }, []);

    useEffect(() => {
        let active = true;
        fetchAdminShareReactions(shareId)
            .then((result) => {
                if (!active) return;
                setPeople(result.people);
                setFailed(false);
            })
            .catch((error) => {
                console.error('Share reactors failed:', error);
                if (active) setFailed(true);
            });
        return () => {
            active = false;
        };
    }, [shareId, version]);

    return (
        <div className="share-picker" onClick={onClose}>
            <div
                ref={sheetRef}
                className="share-picker-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Tepki verenler"
                tabIndex={-1}
                onClick={(event) => event.stopPropagation()}
            >
                <span className="share-picker-grip" aria-hidden="true" />
                <h3 className="share-reactors-title">Tepki verenler</h3>
                {people ? (
                    <ul className="share-reactors">
                        {people.map((person) => (
                            <li key={person.id}>
                                <span className="notification-face">
                                    <PlayerImage src={person.photoURL} alt="" className="h-full w-full object-cover" fallback={<span>{person.displayName.slice(0, 1).toLocaleUpperCase('tr-TR')}</span>} />
                                </span>
                                <strong>{person.displayName}</strong>
                                <span className="share-reactors-emoji">{toReactionEmoji(person.reaction)}</span>
                            </li>
                        ))}
                    </ul>
                ) : !failed && <p role="status">Yükleniyor...</p>}
                {people?.length === 0 && <p>Henüz tepki yok.</p>}
                {failed && <p role="alert">Liste yüklenemedi. Kapatıp yeniden aç.</p>}
            </div>
        </div>
    );
};

export default ShareReactors;
