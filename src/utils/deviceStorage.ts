/**
 * What the browser refused to store, so choices last until the page closes. It
 * goes before the stored value, which is older when only writing fails; null
 * stands for a value that could not be removed.
 */
const memory = new Map<string, string | null>();

/** `localStorage` that never throws; some browsers block it for the whole site. */
export const deviceStorage = {
    getItem: (key: string): string | null => {
        if (memory.has(key)) return memory.get(key) ?? null;
        try {
            return localStorage.getItem(key);
        } catch {
            return null;
        }
    },
    setItem: (key: string, value: string): void => {
        try {
            localStorage.setItem(key, value);
            memory.delete(key);
        } catch {
            memory.set(key, value);
        }
    },
    removeItem: (key: string): void => {
        memory.delete(key);
        try {
            localStorage.removeItem(key);
        } catch {
            memory.set(key, null);
        }
    }
};
