// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { HalfSeasonReportState } from '../hooks/useHalfSeasonReport';

let user: { uid: string } | null = null;
let result: HalfSeasonReportState;
vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ user }) }));
vi.mock('../hooks/useHalfSeasonReport', () => ({ useHalfSeasonReport: () => result }));
vi.mock('../hooks/useFanProfile', () => ({
    useFanProfile: () => ({ profile: { known: 9, played: 16, exact: 3, bestStreak: 4, rank: 2 } })
}));

const { default: SeasonReportBubble } = await import('./SeasonReportBubble');

const open = async () => {
    render(<SeasonReportBubble seasonStartYear={2026} />);
    fireEvent.click(screen.getByRole('button', { name: 'Devre Arası Karnesi' }));
    return screen.findByRole('dialog', { name: 'Devre Arası Karnesi' });
};

describe('SeasonReportBubble', () => {
    beforeEach(() => {
        localStorage.clear();
        user = null;
        result = {
            state: 'ready',
            squad: [],
            report: {
                played: 28, wins: 14, draws: 9, losses: 5, goalsFor: 56, goalsAgainst: 31, cleanSheets: 12,
                scorers: [{ count: 15, names: ['Mason Greenwood'] }, { count: 5, names: ['Oğuz Aydın', 'Talisca'] }],
                biggestWin: { score: '8-0', opponentName: 'Eyupspor', date: '2026-09-20T17:00Z', competition: 'Süper Lig', scorers: [{ count: 4, names: ['Vedat Muriqi'] }] },
                mostStarts: { count: 28, names: ['Milan Škriniar'], goals: 4 }
            }
        };
    });

    it('turns its pages and closes after the last one', async () => {
        await open();
        expect(screen.getByText('maç oynadık')).toBeTruthy();
        const next = () => fireEvent.click(screen.getByRole('button', { name: 'Sonraki sayfa' }));
        next();
        expect(screen.getByText('Mason Greenwood')).toBeTruthy();
        expect(screen.getByText('5’er gol')).toBeTruthy();
        next();
        expect(screen.getByText('Eyüpspor')).toBeTruthy();
        next();
        expect(screen.getByText('Hiç yedek kalmadı')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Karneyi bitir' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.querySelector('.share-ring')?.className).toContain('is-seen');
    });

    it('ends with the fan’s own predictions when signed in', async () => {
        user = { uid: 'fan' };
        await open();
        for (let page = 0; page < 4; page += 1) fireEvent.keyDown(document, { key: 'ArrowRight' });
        expect(screen.getByText('maçın sonucunu bildin')).toBeTruthy();
        expect(screen.getByText('2.')).toBeTruthy();
    });

    it('says so when the data cannot be loaded', async () => {
        result = { state: 'error' };
        await open();
        await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('yüklenemedi'));
    });
});
