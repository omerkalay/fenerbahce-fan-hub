// @vitest-environment happy-dom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import type { CoachRecord } from '../../types';
import CoachRecords from './CoachRecords';

let coaches: CoachRecord[] = [];
vi.mock('../../hooks/useCoaches', () => ({ useCoaches: () => coaches }));

const coach = (name: string, start: string, extra: Partial<CoachRecord> = {}): CoachRecord => ({
    name, start, end: '2026-10-28', wins: 1, draws: 1, losses: 0,
    matches: [3, 1].map((fenerbahceScore) => ({
        id: `${name}-${fenerbahceScore}`, date: `${start}T17:00Z`, league: 'tur.1', opponentId: '7648', opponentName: 'Konyaspor', isHome: true, fenerbahceScore, opponentScore: 1
    })),
    ...extra
});

beforeEach(() => {
    coaches = [
        coach('Emre Belözoğlu', '2026-11-06', { end: undefined }),
        coach('Dirk Kuyt', '2026-10-05', { isInterim: true }),
        coach('İsmail Kartal', '2026-06-18'),
        coach('Domenico Tedesco', '2025-09-09', { end: '2026-04-27' })
    ];
});

it('shows the last three coaches, then all, and opens the matches', async () => {
    render(<CoachRecords />);
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
        'Emre Belözoğlu2,00Kasım 2026 - bugün2 maç, 1 galibiyet',
        'Dirk Kuyt2,00Ekim 2026, geçici2 maç, 1 galibiyet',
        'İsmail Kartal2,00Haziran 2026 - Ekim 20262 maç, 1 galibiyet'
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
    await userEvent.click(screen.getByRole('button', { name: /Tedesco/ }));
    const sheet = within(screen.getByRole('dialog', { name: 'Domenico Tedesco' }));
    expect(sheet.getByText('1 galibiyet, 1 beraberlik, 0 mağlubiyet')).toBeInTheDocument();
    expect(sheet.getAllByRole('listitem')).toHaveLength(2);
});

it('stays hidden until the coaches are counted', () => {
    coaches = [];
    expect(render(<CoachRecords />).container).toBeEmptyDOMElement();
});
