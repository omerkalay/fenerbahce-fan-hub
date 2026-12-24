import { describe, expect, it } from 'vitest';
import {
    BACKDROP_STORAGE_KEY,
    loadBackdrop,
    persistBackdrop,
    resolveBackdrop,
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
    it('is plain on ordinary nights and moves on Champions League nights until one is picked', () => {
        const choice = loadBackdrop(fakeStorage());
        expect(choice).toBeNull();
        expect(resolveBackdrop(choice, false)).toBe('plain');
        expect(resolveBackdrop(choice, true)).toBe('motion');
    });

    it('uses a saved choice on every night', () => {
        for (const choice of ['motion', 'still', 'plain'] as const) {
            expect(resolveBackdrop(choice, false)).toBe(choice);
            expect(resolveBackdrop(choice, true)).toBe(choice);
        }
    });

    it('keeps the on and off choices saved by older versions', () => {
        expect(loadBackdrop(fakeStorage('on'))).toBe('motion');
        expect(loadBackdrop(fakeStorage('off'))).toBe('still');
    });

    it('ignores anything unrecognised', () => {
        expect(loadBackdrop(fakeStorage('maybe'))).toBeNull();
    });

    it('has no choice without storage, or when storage throws', () => {
        expect(loadBackdrop()).toBeNull();
        expect(loadBackdrop(throwingStorage)).toBeNull();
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
