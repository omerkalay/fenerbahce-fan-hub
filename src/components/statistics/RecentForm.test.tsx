// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { FixtureMatch, FormMatch } from '../../types';
import RecentForm from './RecentForm';

const api = vi.hoisted(() => ({ fetchRecentForm: vi.fn(), fetchMatchSummary: vi.fn() }));
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(() => vi.fn()) }));
vi.mock('../../services/api', async (load) => ({ ...await load<typeof import('../../services/api')>(), ...api }));

const entry = (id: string, opponent: string, scored: number, conceded: number, possession: number | null): FormMatch => {
    const team = (name: string) => ({ id, name, shortName: name, abbreviation: null, logo: null, score: null, winner: false });
    const match = {
        id, date: '2026-12-13T16:00Z', summaryAvailable: true, isFbHome: true,
        fbTeam: team('Fenerbahçe'), homeTeam: team('Fenerbahçe'), opponentTeam: team(opponent), awayTeam: team(opponent)
    } as unknown as FixtureMatch;
    return { match, scored, conceded, possession };
};

beforeEach(() => {
    api.fetchRecentForm.mockReset();
    api.fetchMatchSummary.mockReset().mockResolvedValue(null);
});

it('sums the goals and switches to possession, leaving out matches without it', async () => {
    api.fetchRecentForm.mockResolvedValue([entry('1', 'Trabzonspor', 3, 1, 54.3), entry('2', 'Konyaspor', 0, 2, null), entry('3', 'Alanyaspor', 2, 2, 65.6)]);
    render(<RecentForm />);
    expect(await screen.findByText('Son 3 maçta 5 gol attık, 5 yedik')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Topla oynama' }));
    expect(screen.getByText('Son 2 maçın ortalaması %60')).toBeInTheDocument();
    expect(screen.getByText('Bazı maçlarda topla oynama verisi yok.')).toBeInTheDocument();
});

it('opens the details of a tapped match', async () => {
    api.fetchRecentForm.mockResolvedValue([entry('1', 'Trabzonspor', 3, 1, 54.3)]);
    render(<RecentForm />);
    await userEvent.click(await screen.findByRole('button', { name: /^Trabzonspor.*3-1, maç detayı$/ }));
    expect(screen.getByRole('dialog', { name: 'Maç Merkezi' })).toBeInTheDocument();
    expect(api.fetchMatchSummary).toHaveBeenCalledWith('1');
});

it('shows only goals when no match has possession', async () => {
    api.fetchRecentForm.mockResolvedValue([entry('1', 'Trabzonspor', 0, 0, null)]);
    render(<RecentForm />);
    expect(await screen.findByText('Son 1 maçta 0 gol attık, 0 yedik')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Topla oynama' })).not.toBeInTheDocument();
});

it('says so when the matches cannot be loaded', async () => {
    api.fetchRecentForm.mockRejectedValue(new Error('offline'));
    render(<RecentForm />);
    expect(await screen.findByText('Form verileri yüklenemedi.')).toBeInTheDocument();
});
