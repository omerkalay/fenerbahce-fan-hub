import { describe, expect, it } from 'vitest';
import { findByPlayerName } from './playerIdentity';
import { averageRating, findPlayerStatus, listPlayerMatches, summarizeXiPicks } from './playerProfile';
import type { PlayerMatchRecord, PlayerStatusEntry } from '../types';

const named = (...names: string[]) => names.map((name) => ({ name }));

describe('findByPlayerName', () => {
    it('matches ESPN and SofaScore spellings of the same player', () => {
        expect(findByPlayerName(named('Milan Škriniar', 'Fred'), 'Milan Skriniar')?.name).toBe('Milan Škriniar');
        expect(findByPlayerName(named('Levent Mercan'), 'Munir Mercan')?.name).toBe('Levent Mercan');
        expect(findByPlayerName(named('Ederson', 'Fred'), 'Ederson Moraes')?.name).toBe('Ederson');
        expect(findByPlayerName(named('İrfan Can Kahveci'), 'Irfan Kahveci')?.name).toBe('İrfan Can Kahveci');
    });

    it('never mixes up two players who share a name part', () => {
        expect(findByPlayerName(named('Yiğit Efe Demir'), 'Kerem Demir')).toBeNull();
        expect(findByPlayerName(named('Can Uzun', 'Can Bartu'), 'Can')).toBeNull();
    });
});

const record = (date: number, rating: number | null): PlayerMatchRecord => ({
    date,
    opponentName: 'Konyaspor',
    fenerbahceIsHome: true,
    score: { fenerbahce: '2', opponent: '0' },
    players: [{ name: 'Fred', jersey: '13', started: true, goals: 1, rating }]
});

describe('player season', () => {
    it('lists matches latest first and averages only rated ones', () => {
        const matches = listPlayerMatches({ a: record(1, 7), b: record(3, 8), c: record(2, null) }, 'Fred');
        expect(matches.map((match) => match.id)).toEqual(['b', 'c', 'a']);
        expect(averageRating(matches)).toEqual({ value: 7.5, count: 2 });
        expect(averageRating([])).toBeNull();
        expect(listPlayerMatches({ a: record(1, 7) }, 'Ederson')).toEqual([]);
    });

    it('counts how many predictions included the player', () => {
        const picks = { 1: { predictions: 4, picks: { 7: 3 } }, 2: { predictions: 6 } };
        expect(summarizeXiPicks(picks, 7)).toEqual({ picked: 3, predictions: 10, percent: 30 });
        expect(summarizeXiPicks({}, 7)).toBeNull();
        expect(summarizeXiPicks(picks, undefined)).toBeNull();
    });

    it('finds the status by squad id first and ignores fit entries', () => {
        const entry = (over: Partial<PlayerStatusEntry>): PlayerStatusEntry => ({ name: 'Fred', status: 'injured', detail: '', returnDate: '', updatedAt: 1, ...over });
        const player = { id: 7, name: 'Fred', position: 'M' };
        expect(findPlayerStatus([entry({ name: 'F.', source: 'squad', playerId: '7' })], player, 'Fred')?.status).toBe('injured');
        expect(findPlayerStatus([entry({ status: 'fit' })], player, 'Fred')).toBeNull();
    });
});
