import { describe, expect, it } from 'vitest';
import { resolveMatchSkin, skinForCompetition } from './matchSkin';
import type { MatchData } from '../types';

const buildMatch = (tournamentName: string, uniqueName?: string): MatchData => ({
    id: 1,
    startTimestamp: 1_760_000_000,
    homeTeam: { id: 3052, name: 'Fenerbahçe' },
    awayTeam: { id: 1649, name: 'Olympique Lyonnais' },
    tournament: {
        name: tournamentName,
        ...(uniqueName ? { uniqueTournament: { name: uniqueName } } : {}),
    },
} as MatchData);

describe('resolveMatchSkin', () => {
    it.each([
        ['UEFA Champions League', 'ucl-night'],
        ['UEFA Şampiyonlar Ligi', 'ucl-night'],
        ['UEFA Sampiyonlar Ligi', 'ucl-night'],
        ['UEFA Europa League', 'cup-europa'],
        ['UEFA Avrupa Ligi', 'cup-europa'],
        ['UEFA Conference League', 'cup-conference'],
        ['UEFA Europa Conference League', 'cup-conference'],
        ['UEFA Konferans Ligi', 'cup-conference'],
        ['Trendyol Süper Lig', 'default'],
        ['TFF Süper Kupa', 'default'],
    ])('gives a %s match the %s skin', (name, skin) => {
        expect(resolveMatchSkin(buildMatch(name), 'classic')).toBe(skin);
        expect(resolveMatchSkin(buildMatch('Grup Maçı', name), 'classic')).toBe(skin);
        expect(resolveMatchSkin(buildMatch(name, 'Grup Maçı'), 'classic')).toBe(skin);
    });

    it('stays default without a match and in the white-kit theme', () => {
        expect(resolveMatchSkin(null, 'classic')).toBe('default');
        expect(resolveMatchSkin(buildMatch('UEFA Europa League'), 'white-kit')).toBe('default');
    });
});

describe('skinForCompetition', () => {
    it.each([
        ['UEFA Şampiyonlar Ligi Elemeleri', 'ucl-night'],
        ['UEFA Avrupa Ligi Play-off', 'cup-europa'],
        ['UEFA Konferans Ligi', 'cup-conference'],
        ['Trendyol Süper Lig', 'default'],
        ['Türkiye Kupası', 'default'],
        ['Süper Kupa', 'default'],
    ])('gives the shared card of a %s match the %s look', (name, skin) => {
        expect(skinForCompetition(name)).toBe(skin);
    });
});
