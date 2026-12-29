// @vitest-environment happy-dom
import { Activity } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ fetchPlayerDirectory: vi.fn(), fetchSeasonPlayerData: vi.fn(), BACKEND_URL: '' }));
const loadFixtureList = vi.hoisted(() => vi.fn());
vi.mock('../../services/api', () => api);
vi.mock('../../hooks/useFixtureData', () => ({ loadFixtureList }));
vi.mock('../../services/api/data-source', () => ({ DEFAULT_DATA_SOURCE_MODES: { fixtures: 'espn', standings: 'espn', statistics: 'espn' } }));

import SquadAppearances from './SquadAppearances';

const row = (name: string, started = true) => ({ name, jersey: '1', started });
const record = (day: number, league: string, players: ReturnType<typeof row>[]) => ({
    date: Date.UTC(2026, 9, day), league, opponentName: `Rakip ${day}`, fenerbahceIsHome: true, score: { fenerbahce: '1', opponent: '0' }, players
});

describe('SquadAppearances', () => {
    beforeEach(() => {
        api.fetchPlayerDirectory.mockResolvedValue([{ id: 1, name: 'Milan Škriniar', position: 'D', number: 37 }]);
        loadFixtureList.mockResolvedValue({ matches: [] });
        api.fetchSeasonPlayerData.mockResolvedValue({ matches: {
            b: record(2, 'uefa.champions', [row('Milan Skriniar'), row('Bir Oyuncu', false), row('Iki Oyuncu')]),
            a: record(1, 'tur.1', [row('Milan Skriniar'), row('Bir Oyuncu'), row('Son Oyuncu', false)]),
            cup: record(3, 'turkiye-kupasi', [row('Son Oyuncu')]),
            friendly: record(4, 'club.friendly', [row('Son Oyuncu')])
        } });
    });
    afterEach(() => { cleanup(); vi.clearAllMocks(); });

    it('shows three players and opens the tapped one match by match', async () => {
        render(<SquadAppearances seasonStartYear={2026} />);
        const first = await screen.findByRole('button', { name: /Milan Škriniar/ });
        expect(screen.getByText('2 lig ve Avrupa maçı')).toBeTruthy();
        expect(screen.getAllByRole('listitem')).toHaveLength(3);
        expect(screen.queryByText('Son Oyuncu')).toBeNull();
        expect(loadFixtureList).not.toHaveBeenCalled();

        fireEvent.click(first);
        const sheet = within(await screen.findByRole('dialog'));
        expect(sheet.getByText('2 ilk 11')).toBeTruthy();
        expect(sheet.getByText('Son Oyuncu')).toBeTruthy();

        fireEvent.click(sheet.getByRole('button', { name: /Bir Oyuncu/ }));
        expect(sheet.getByText('1 ilk 11, 1 sonradan')).toBeTruthy();
        expect(sheet.getByText('Rakip 1, 1 Eki: ilk 11')).toBeTruthy();
        expect(sheet.getByText('Rakip 2, 2 Eki: sonradan girdi')).toBeTruthy();
        expect(sheet.queryByText('2 ilk 11')).toBeNull();
    });

    it('stays away in seasons without lineups', async () => {
        api.fetchSeasonPlayerData.mockResolvedValue({ matches: {} });
        const { container } = render(<SquadAppearances seasonStartYear={2023} />);
        await waitFor(() => expect(container.innerHTML).toBe(''));
    });

    it('says so when the lineups cannot be loaded', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        api.fetchSeasonPlayerData.mockRejectedValue(new Error('offline'));
        render(<SquadAppearances seasonStartYear={2026} />);
        expect(await screen.findByText('Maç kadroları yüklenemedi.')).toBeTruthy();
    });

    it('keeps the list when the page comes back, even without a connection', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><SquadAppearances seasonStartYear={2026} /></Activity>;
        const { rerender } = render(page('visible'));
        await screen.findByText('2 lig ve Avrupa maçı');
        api.fetchSeasonPlayerData.mockRejectedValue(new Error('offline'));
        rerender(page('hidden'));
        rerender(page('visible'));
        expect(screen.getByText('2 lig ve Avrupa maçı')).toBeVisible();
        await waitFor(() => expect(api.fetchSeasonPlayerData).toHaveBeenCalledTimes(2));
        expect(screen.getByText('2 lig ve Avrupa maçı')).toBeVisible();
    });
});
