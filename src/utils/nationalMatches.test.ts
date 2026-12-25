import { describe, expect, it } from 'vitest';
import type { NationalMatch, NationalPlayer } from '../types';
import { describeTotalMinutes, listNationalMatches, listNationalRows, pickFocusDay, sumNationalPlayers } from './nationalMatches';

const HOUR = 60 * 60 * 1000;
const FRIDAY = Date.UTC(2027, 2, 26, 17);
const MONDAY = Date.UTC(2027, 2, 29, 18, 45);

const player = (overrides: Partial<NationalPlayer> = {}): NationalPlayer => ({
    id: '1', name: 'Kerem Aktürkoğlu', teamId: '465', started: true, played: true, off: false, minutes: 90, goals: 0, assists: 0, ...overrides
});
const match = (id: string, date: number, overrides: Partial<NationalMatch> = {}): NationalMatch => ({
    id, date, state: 'post', hasLineup: true,
    home: { id: '465', name: 'Türkiye' }, away: { id: '468', name: 'Slovakya' },
    players: [player()], expected: [], ...overrides
});
const upcoming = (id: string, date: number) => match(id, date, { state: 'pre', hasLineup: false, players: [], expected: [{ id: '1', name: 'Kerem Aktürkoğlu', teamId: '465' }] });
const list = (matches: NationalMatch[], now: number) => (
    listNationalMatches({ matches: Object.fromEntries(matches.map((item) => [item.id, item])) }, now)
);

describe('national matches', () => {
    it('shows only during a break', () => {
        const matches = [upcoming('a', FRIDAY)];
        expect(list(matches, FRIDAY - 4 * 24 * HOUR)).toEqual([]);
        expect(list(matches, FRIDAY - 2 * 24 * HOUR)).toHaveLength(1);
        expect(list([match('a', FRIDAY)], FRIDAY + 3 * 24 * HOUR)).toEqual([]);
        expect(listNationalMatches(null, FRIDAY)).toEqual([]);
    });

    it('leaves out matches none of our players took part in', () => {
        const matches = [
            match('bench', FRIDAY, { players: [player({ played: false, minutes: 0 })] }),
            match('nobody', FRIDAY, { players: [], expected: [{ id: '3', name: 'Nathan Aké', teamId: '468' }] }),
            match('postponed', FRIDAY, { unplayed: true }),
            match('unknown', FRIDAY, { hasLineup: false, players: [], expected: [{ id: '3', name: 'Nathan Aké', teamId: '468' }] })
        ];
        expect(list(matches, FRIDAY + 4 * HOUR).map((item) => item.id)).toEqual(['unknown']);
    });

    it('keeps the last results until the next match day is near', () => {
        const matches = [match('a', FRIDAY), upcoming('b', MONDAY)];
        const idsAt = (now: number) => pickFocusDay(matches, now).map((item) => item.id);
        expect(idsAt(MONDAY - 10 * HOUR)).toEqual(['a']);
        expect(idsAt(MONDAY - 2 * HOUR)).toEqual(['b']);
        expect(pickFocusDay([upcoming('b', MONDAY)], FRIDAY).map((item) => item.id)).toEqual(['b']);
    });

    it('adds up a break without inventing minutes', () => {
        const [total] = sumNationalPlayers([
            match('a', FRIDAY, { players: [player({ minutes: 70, goals: 1 })] }),
            match('b', MONDAY, { players: [player({ minutes: null, assists: 1 })] })
        ]);
        expect(total).toMatchObject({ country: 'Türkiye', matches: 2, goals: 1, assists: 1 });
        expect(describeTotalMinutes(total)).toBe('70+ dk');
    });

    it('puts scorers first and the bench last', () => {
        const rows = listNationalRows([match('a', FRIDAY, { players: [
            player({ id: '2', name: 'Bench', played: false, started: false, minutes: 0 }),
            player({ id: '3', name: 'Full' }),
            player({ id: '4', name: 'Scorer', teamId: '468', started: false, minutes: 29, goals: 1 })
        ] })]);
        expect(rows.map(({ name, minutes, note }) => [name, minutes, note])).toEqual([
            ['Scorer', 29, 'Yedek'], ['Full', 90, 'İlk 11'], ['Bench', null, 'Süre almadı']
        ]);
    });

    it('says when the time is unknown, before the match and without a lineup', () => {
        const [soon] = listNationalRows([upcoming('a', FRIDAY)]);
        expect(soon).toMatchObject({ label: '20:00', note: 'Son kadroda', minutes: null });
        const noLineup = match('b', FRIDAY, { hasLineup: false, players: [], expected: upcoming('b', FRIDAY).expected });
        expect(listNationalRows([noLineup])[0]).toMatchObject({ minutes: null, note: 'Süresi bilinmiyor' });
        const scorer = match('c', FRIDAY, { hasLineup: false, players: [player({ started: undefined, minutes: undefined, goals: 1 })] });
        expect(listNationalRows([scorer])[0]).toMatchObject({ minutes: null, note: 'Süresi bilinmiyor', goals: 1 });
    });
});
