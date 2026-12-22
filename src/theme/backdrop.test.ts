import { describe, expect, it } from 'vitest';
import {
    BACKDROP_STORAGE_KEY,
    DEFAULT_BACKDROP,
    loadBackdrop,
    persistBackdrop,
} from './backdrop';

const fakeStorage = (initial?: string) => {
    const store = new Map<string, string>();
    if (initial !== undefined) store.set(BACKDROP_STORAGE_KEY, initial);
    return {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => { store.set(key, value); },
        read: () => store.get(BACKDROP_STORAGE_KEY),
    };
};

const throwingStorage = {
    getItem: () => { throw new Error('blocked'); },
    setItem: () => { throw new Error('blocked'); },
};

describe('backdrop preference', () => {
    it('defaults to the moving backdrop when nothing has been saved', () => {
        expect(loadBackdrop(fakeStorage())).toBe('motion');
        expect(DEFAULT_BACKDROP).toBe('motion');
    });

    it('keeps the on and off choices saved by older versions', () => {
        expect(loadBackdrop(fakeStorage('on'))).toBe('motion');
        expect(loadBackdrop(fakeStorage('off'))).toBe('still');
    });

    it('falls back to the default for anything unrecognised', () => {
        expect(loadBackdrop(fakeStorage('maybe'))).toBe('motion');
    });

    it('stays on the default without storage, or when storage throws', () => {
        expect(loadBackdrop()).toBe('motion');
        expect(loadBackdrop(throwingStorage)).toBe('motion');
    });

    it('round-trips every choice and reports whether it stuck', () => {
        const storage = fakeStorage();
        for (const backdrop of ['plain', 'still', 'motion'] as const) {
            expect(persistBackdrop(backdrop, storage)).toBe(true);
            expect(loadBackdrop(storage)).toBe(backdrop);
        }
        expect(persistBackdrop('plain')).toBe(false);
        expect(persistBackdrop('plain', throwingStorage)).toBe(false);
    });
});
