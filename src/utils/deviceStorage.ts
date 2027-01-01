/** Used while the browser refuses its storage, so choices last until the page closes. */
const memory = new Map<string, string>();

/** `localStorage` that never throws; some browsers block it for the whole site. */
export const deviceStorage = {
    getItem: (key: string): string | null => {
        try {
            return localStorage.getItem(key);
        } catch {
            return memory.get(key) ?? null;
        }
    },
    setItem: (key: string, value: string): void => {
        try {
            localStorage.setItem(key, value);
        } catch {
            memory.set(key, value);
        }
    },
    removeItem: (key: string): void => {
        memory.delete(key);
        try {
            localStorage.removeItem(key);
        } catch {
            // Only the copy in memory was there.
        }
    }
};
