const KEY_PREFIX = 'fb_copy_';

/**
 * The last answer for a card that sits above others on the home screen. Drawn
 * with the page, so that the card does not push the rest down a moment later.
 */
export const readDeviceCopy = <T>(name: string): T | null => {
    try {
        return JSON.parse(localStorage.getItem(KEY_PREFIX + name) ?? 'null') as T | null;
    } catch {
        return null;
    }
};

export const saveDeviceCopy = (name: string, value: unknown): void => {
    try {
        if (value == null) localStorage.removeItem(KEY_PREFIX + name);
        else localStorage.setItem(KEY_PREFIX + name, JSON.stringify(value));
    } catch {
        // Full or blocked storage only costs the early drawing.
    }
};
