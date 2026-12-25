// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { getCurrentSeasonStartYear } from '../../utils/seasons';

const fetchPointsRun = vi.fn();
vi.mock('../../services/api', () => ({ FENERBAHCE_ESPN_ID: '436', GALATASARAY_ESPN_ID: '432', fetchPointsRun }));
const { default: PointsRace } = await import('./PointsRace');

const season = getCurrentSeasonStartYear();
const answer = (runs: Record<string, number[]>) => fetchPointsRun.mockImplementation(async (team: string, year: number) => {
    const run = runs[`${team}:${year}`];
    if (!run) throw new Error('no data');
    return run;
});

describe('PointsRace', () => {
    beforeEach(() => { fetchPointsRun.mockReset(); });

    it('compares with last season after the same number of matches, then with Galatasaray', async () => {
        answer({ [`436:${season}`]: [0, 3, 4], [`436:${season - 1}`]: [0, 3, 6, 9], [`432:${season}`]: [0, 1] });
        render(<PointsRace />);
        expect(await screen.findByText('2 puan geride')).toBeTruthy();
        expect(screen.getByText(/^2 maç sonunda 4 puan, .* sezonunda 6$/)).toBeTruthy();

        fireEvent.change(screen.getByLabelText('Karşılaştır'), { target: { value: 'galatasaray' } });
        expect(await screen.findByText('2 puan önde')).toBeTruthy();
        expect(screen.getByText('1 maç sonunda 3 puan, Galatasaray 1')).toBeTruthy();
    });

    it('stays away until the first league match is over', async () => {
        answer({ [`436:${season}`]: [0], [`436:${season - 1}`]: [0, 3] });
        const { container } = render(<PointsRace />);
        await waitFor(() => expect(container.innerHTML).toBe(''));
    });

    it('says so when the data cannot be loaded', async () => {
        answer({});
        render(<PointsRace />);
        expect(await screen.findByText('Puan yarışı yüklenemedi.')).toBeTruthy();
    });
});
