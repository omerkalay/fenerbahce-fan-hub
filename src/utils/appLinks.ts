import { useCallback, useEffect, useState } from 'react';

const LINK_EVENT = 'fbhub:app-link';

/** Takes one value out of the address bar, so that a reload does not repeat it. */
const takeLinkParam = (name: string): string | null => {
    const url = new URL(window.location.href);
    const value = url.searchParams.get(name);
    if (value) {
        url.searchParams.delete(name);
        window.history.replaceState(window.history.state, '', url);
    }
    return value;
};

/** Opens a link of this site without a reload; what it names is picked up by `useLinkParam`. */
export const openAppLink = (link: string): void => {
    const url = new URL(window.location.href);
    url.search = new URL(link, window.location.href).search;
    window.history.replaceState(window.history.state, '', url);
    window.dispatchEvent(new Event(LINK_EVENT));
};

/**
 * The value a push notification or a row of the notification list carries for
 * one part of the site, until that part clears it.
 */
export const useLinkParam = (name: string): [string | null, () => void] => {
    const [value, setValue] = useState<string | null>(null);

    useEffect(() => {
        const take = () => {
            const next = takeLinkParam(name);
            if (next) setValue(next);
        };
        take();
        window.addEventListener(LINK_EVENT, take);
        return () => window.removeEventListener(LINK_EVENT, take);
    }, [name]);

    return [value, useCallback(() => setValue(null), [])];
};
