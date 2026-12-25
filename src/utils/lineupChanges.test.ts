import { describe, expect, it } from 'vitest';
import type { FixtureMatch, LineupPlayer } from '../types';
import { compareStarters, findPreviousLineupMatch } from './lineupChanges';

const player = (name: string, jersey: string): LineupPlayer => ({ name, jersey, position: '' });
const eleven = (...first: LineupPlayer[]) => [
    ...first,
    ...Array.from({ length: 11 - first.length }, (_, index) => player(`Oyuncu${index} Soyad${index}`, String(50 + index))),
];
const match = (id: string, date: string, extra: Partial<FixtureMatch> = {}) => ({
    id, date, summaryAvailable: true, status: { completed: true }, competitionGroup: 'superlig', ...extra,
} as FixtureMatch);

describe('compareStarters', () => {
    it('lists who came in and who went out', () => {
        expect(compareStarters(
            eleven(player('Nélson Semedo', '27'), player('Ederson', '31')),
            eleven(player('Mert Müldür', '18'), player('Ederson', '31')),
        )).toEqual({ cameIn: ['Nélson Semedo'], wentOut: ['Mert Müldür'] });
    });

    it('knows the same player under another spelling or word order', () => {
        expect(compareStarters(
            eleven(player('Kerem Aktürkoğlu', '9'), player('Dorgeles Nene', '45'), player('Fred Rodrigues', '7')),
            eleven(player('Kerem Akturkoglu', '9'), player('Nene Dorgeles', '45'), player('Fred', '7')),
        )).toEqual({ cameIn: [], wentOut: [] });
    });

    it('counts a new player who took over a shirt number as a change', () => {
        expect(compareStarters(eleven(player('Yeni Transfer', '10')), eleven(player('Marco Asensio', '10'))))
            .toEqual({ cameIn: ['Yeni Transfer'], wentOut: ['Marco Asensio'] });
    });

    it('says nothing when a lineup is incomplete', () => {
        expect(compareStarters(eleven().slice(1), eleven())).toBeNull();
        expect(compareStarters(eleven(), undefined)).toBeNull();
    });
});

describe('findPreviousLineupMatch', () => {
    const kickoff = Date.parse('2027-01-16T16:00:00Z');

    it('takes the latest official match with a lineup before kickoff', () => {
        expect(findPreviousLineupMatch([
            match('lig', '2026-12-18T17:00Z'),
            match('kupa', '2026-12-22T17:00Z', { summaryAvailable: false, competitionGroup: 'cup' }),
            match('hazirlik', '2027-01-08T17:00Z', { competitionGroup: 'friendly' }),
            match('eski', '2026-12-13T16:00Z'),
            match('bu mac', '2027-01-16T16:00Z'),
        ], kickoff)?.id).toBe('lig');
    });

    it('finds nothing before the first match of a season', () => {
        expect(findPreviousLineupMatch([match('sonraki', '2027-01-20T17:00Z')], kickoff)).toBeNull();
    });
});
