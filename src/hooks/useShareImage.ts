import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/authContextDef';
import { fetchShareImage } from '../services/api';

/** Pictures loaded for the signed-in fan, so that the ring and the open share load each one once. */
const loaded = new Map<string, Promise<string>>();
let loadedFor: string | null = null;

const forgetImages = () => {
    for (const image of loaded.values()) void image.then((url) => URL.revokeObjectURL(url), () => undefined);
    loaded.clear();
};

/**
 * The picture of a share as an address for `<img>`. The server only hands it to
 * a signed-in fan, which an image tag alone cannot prove. `null` loads nothing.
 */
const useShareImage = (shareId: string | null): { url: string | null; failed: boolean } => {
    const { user } = useAuth();
    const [state, setState] = useState<{ id: string; url: string | null } | null>(null);

    useEffect(() => {
        if (!shareId || !user) return;
        if (loadedFor !== user.uid) {
            forgetImages();
            loadedFor = user.uid;
        }
        let image = loaded.get(shareId);
        if (!image) {
            image = user.getIdToken()
                .then((idToken) => fetchShareImage(shareId, idToken))
                .then((blob) => URL.createObjectURL(blob));
            loaded.set(shareId, image);
        }
        let active = true;
        image.then((url) => {
            if (active) setState({ id: shareId, url });
        }, (loadError) => {
            loaded.delete(shareId);
            console.error('Share picture could not be loaded:', loadError);
            if (active) setState({ id: shareId, url: null });
        });
        return () => {
            active = false;
        };
    }, [shareId, user]);

    const current = user && state?.id === shareId ? state : null;
    return { url: current?.url ?? null, failed: Boolean(current && !current.url) };
};

export default useShareImage;
