// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => ({ value: null as Record<string, number> | null, path: '' }));
vi.mock('../../services/keptValue', () => ({
    onKeptValue: (path: string, onData: (snapshot: { val: () => unknown }) => void) => {
        stored.path = path;
        onData({ val: () => stored.value });
        return () => undefined;
    }
}));

import MarketValue from './MarketValue';

beforeEach(() => {
    stored.value = null;
});

it('shows only the value until a second month is known', () => {
    stored.value = { '2026-12': 18_600_000 };
    render(<MarketValue playerId={903324} value={18_600_000} />);
    expect(stored.path).toBe('cache/valueHistory/players/903324');
    expect(screen.getByRole('region', { name: 'Piyasa değeri' })).toHaveTextContent(/^Piyasa değeri18,6 milyon €$/);
    expect(screen.queryByRole('img')).toBeNull();
});

it('draws the months in order over a new season', () => {
    stored.value = { '2027-08': 17_800_000, '2026-12': 18_600_000, '2027-02': 19_000_000 };
    render(<MarketValue playerId="1" value={17_800_000} />);
    expect(screen.getByText('Aralık 2026 ayından beri')).toBeInTheDocument();
    expect(screen.getByText('-800 bin €')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName('Aralık 2026 18,6 milyon €, Şubat 2027 19 milyon €, Ağustos 2027 17,8 milyon €');
});

it('says so when the value stayed the same', () => {
    stored.value = { '2026-12': 5_000_000, '2027-01': 5_000_000 };
    render(<MarketValue playerId="1" value={5_000_000} />);
    expect(screen.getByText('Değişmedi')).toBeInTheDocument();
});
