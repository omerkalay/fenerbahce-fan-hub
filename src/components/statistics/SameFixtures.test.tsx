// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { LeagueResult } from '../../services/api/points-race';
import { getCurrentSeasonStartYear } from '../../utils/seasons';

const fetchLeagueResults = vi.fn();
vi.mock('../../services/api', () => ({ BACKEND_URL: '', FENERBAHCE_ESPN_ID: '436', fetchLeagueResults }));
const { default: SameFixtures } = await import('./SameFixtures');

const result = (opponentId: string, isHome: boolean, own: number, other: number): LeagueResult => ({
    id: `${opponentId}${isHome}${own}${other}`, date: '2026-09-01T17:00Z', isHome, opponentId, opponentName: `Club ${opponentId}`, own, other
});
const answer = (now: LeagueResult[], before: LeagueResult[]) => fetchLeagueResults
    .mockImplementation(async (_team: string, year: number) => (year === getCurrentSeasonStartYear() ? now : before));

describe('SameFixtures', () => {
    beforeEach(() => { fetchLeagueResults.mockReset(); });

    it('compares only the same opponent on the same side', async () => {
        answer(
            [result('1', true, 2, 0), result('2', false, 1, 1), result('3', true, 1, 0)],
            [result('1', true, 1, 1), result('2', false, 2, 0), result('3', false, 0, 3)]
        );
        render(<SameFixtures />);
        expect(await screen.findByText('Aynı 2 maçtan bu sezon 4, geçen sezon 4 puan')).toBeTruthy();
        expect(screen.getByText('Puanlar eşit')).toBeTruthy();
        expect(screen.getByText('+2')).toBeTruthy();
        expect(screen.getByText('−2')).toBeTruthy();
        // Away scores read home side first.
        expect(screen.getByText('0-2')).toBeTruthy();
        expect(screen.queryByText('Club 3')).toBeNull();
    });

    it('starts with three rows', async () => {
        const five = ['1', '2', '3', '4', '5'].map((id) => result(id, true, 1, 0));
        answer(five, five.map((item) => ({ ...item, own: 0 })));
        render(<SameFixtures />);
        expect(await screen.findByText('10 puan öndeyiz')).toBeTruthy();
        expect(screen.getAllByRole('listitem')).toHaveLength(3);
        fireEvent.click(screen.getByText('Daha Fazla'));
        expect(screen.getAllByRole('listitem')).toHaveLength(5);
    });

    it('stays away without a pair', async () => {
        answer([], [result('1', true, 1, 0)]);
        const { container } = render(<SameFixtures />);
        await waitFor(() => expect(fetchLeagueResults).toHaveBeenCalledTimes(2));
        expect(container.innerHTML).toBe('');
    });
});
