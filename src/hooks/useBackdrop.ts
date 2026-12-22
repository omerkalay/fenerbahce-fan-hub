import { useCallback, useEffect, useState } from 'react';
import { BACKDROP_EVENT, loadBackdrop, persistBackdrop, type BackdropId } from '../theme/backdrop';

const storage = (): Storage | undefined => {
    if (typeof window === 'undefined') return undefined;

    try {
        return window.localStorage;
    } catch {
        return undefined;
    }
};

/**
 * Reads the backdrop preference and keeps every caller in step: the choice in
 * Ayarlar and the backdrop itself both use this, and a change in one reaches
 * the other through `BACKDROP_EVENT`.
 */
export const useBackdrop = (): [BackdropId, (backdrop: BackdropId) => void] => {
    const [backdrop, setBackdrop] = useState(() => loadBackdrop(storage()));

    useEffect(() => {
        const handleChange = (event: Event) => setBackdrop((event as CustomEvent<BackdropId>).detail);
        /* Another tab writing the same key. */
        const handleStorage = () => setBackdrop(loadBackdrop(storage()));
        window.addEventListener(BACKDROP_EVENT, handleChange);
        window.addEventListener('storage', handleStorage);

        return () => {
            window.removeEventListener(BACKDROP_EVENT, handleChange);
            window.removeEventListener('storage', handleStorage);
        };
    }, []);

    const update = useCallback((next: BackdropId) => {
        persistBackdrop(next, storage());
        window.dispatchEvent(new CustomEvent(BACKDROP_EVENT, { detail: next }));
    }, []);

    return [backdrop, update];
};

export default useBackdrop;
