// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { EuropeanGoal, EuropeanGoalMatch } from '../../types';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import EuropeanGoalMap from './EuropeanGoalMap';

const stored = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn(),
    onValue: vi.fn((_ref: unknown, next) => { next({ val: () => stored.value }); return vi.fn(); })
}));
afterEach(cleanup);

const goal = (player: string, extra: Partial<EuropeanGoal> = {}): EuropeanGoal => ({ clock: "29'", player, x: 90, y: 50, isOwn: true, body: 'left', ...extra });
const match: EuropeanGoalMatch = {
    id: '1', date: '2026-11-04T20:00Z', opponentId: '364', opponentName: 'Liverpool', isHome: true, fenerbahceScore: 3, opponentScore: 1,
    goals: [goal('Archie Brown', { body: 'head' }), goal('Mason Greenwood', { x: 70, isFreeKick: true }), goal('Alexander Isak', { isOwn: false, isPenalty: true })]
};
const show = (seasonStartYear = getCurrentSeasonStartYear(), matches: unknown = [match]) => {
    stored.value = { seasonStartYear, updatedAt: 1, matches };
    return render(<EuropeanGoalMap />);
};

it('shows nothing without goals or for a past season', () => {
    expect(show(getCurrentSeasonStartYear() - 1).container).toBeEmptyDOMElement();
    // Firebase leaves out empty lists.
    expect(show(undefined, [{ ...match, goals: undefined }]).container).toBeEmptyDOMElement();
});

it('opens on our last goal, steps back and switches to the goals we let in', async () => {
    show();
    expect(screen.getByRole('img', { name: 'Attığımız 2 gol' })).toBeInTheDocument();
    expect(screen.getByText('Mason Greenwood')).toBeInTheDocument();
    expect(screen.getByText('Liverpool evde 3-1, serbest vuruş')).toBeInTheDocument();
    expect(screen.getByText('Ceza sahası dışı').parentElement).toHaveTextContent('1');
    expect(screen.getByText('1 golün yeri bilinmiyor')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Önceki gol' }));
    expect(screen.getByText('Liverpool evde 3-1, kafayla')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Önceki gol' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Yediğimiz 1' }));
    expect(screen.getByText('Liverpool evde 3-1, penaltı')).toBeInTheDocument();
    expect(screen.getByText(/bilinmiyor/)).not.toBeVisible();
});
