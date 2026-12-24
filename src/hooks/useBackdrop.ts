import { useCallback, useEffect, useState } from 'react';
import { BACKDROP_EVENT, loadBackdrop, persistBackdrop, resolveBackdrop, type BackdropId } from '../theme/backdrop';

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
 * the other through `BACKDROP_EVENT`. The night only matters until one is picked.
 */
export const useBackdrop = (isUclNight: boolean): [BackdropId, (backdrop: BackdropId) => void] => {
    const [choice, setChoice] = useState(() => loadBackdrop(storage()));

    useEffect(() => {
        const handleChange = (event: Event) => setChoice((event as CustomEvent<BackdropId>).detail);
        /* Another tab writing the same key. */
        const handleStorage = () => setChoice(loadBackdrop(storage()));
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

    return [resolveBackdrop(choice, isUclNight), update];
};

export default useBackdrop;
