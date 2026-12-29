// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { Activity } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

let publish: ((value: unknown) => void) | null = null;
vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('../../services/api', () => ({ fetchPlayerDirectory: async () => [] }));
vi.mock('firebase/database', () => ({
    ref: (_database: unknown, path: string) => path,
    onValue: (_path: string, callback: (snapshot: { val: () => unknown }) => void) => {
        publish = (value) => callback({ val: () => value });
        return vi.fn();
    }
}));

const { default: MotmLeaderboard } = await import('./MotmLeaderboard');

describe('MotmLeaderboard', () => {
    it('ranks players by how many times fans picked them', () => {
        render(<MotmLeaderboard seasonStartYear={2026} />);
        act(() => publish?.({
            a: { name: 'Anderson Talisca', count: 2 },
            b: { name: 'Kerem Aktürkoğlu', count: 4 },
            c: { name: 'Fred', count: 1 },
            d: { name: 'Ederson', count: 1 },
            e: { name: 'Milan Škriniar', count: 1 },
            f: { name: 'Marco Asensio', count: 1 }
        }));

        expect(screen.getByText('Maçın Oyuncusu')).toBeInTheDocument();
        expect(screen.getByText('Taraftar oylarıyla seçilmiştir.')).toBeInTheDocument();
        const names = screen.getAllByText(/Kerem|Talisca|Fred|Ederson|Škriniar|Asensio/).map((node) => node.textContent);
        expect(names.slice(0, 2)).toEqual(['Kerem Aktürkoğlu', 'Anderson Talisca']);
        expect(names).toHaveLength(3);

        fireEvent.click(screen.getByRole('button', { name: 'Daha Fazla' }));
        expect(screen.getAllByText(/Kerem|Talisca|Fred|Ederson|Škriniar|Asensio/)).toHaveLength(6);
    });

    it('says when nobody has been picked this season', () => {
        render(<MotmLeaderboard seasonStartYear={2027} />);
        act(() => publish?.(null));
        expect(screen.getByText('Bu sezon henüz maçın oyuncusu seçilmedi.')).toBeInTheDocument();
    });

    it('keeps the list on screen when the page comes back', () => {
        const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><MotmLeaderboard seasonStartYear={2026} /></Activity>;
        const { rerender } = render(page('visible'));
        act(() => publish?.({ a: { name: 'Fred', count: 1 } }));
        rerender(page('hidden'));
        rerender(page('visible'));
        expect(screen.getByText('Fred')).toBeVisible();
    });
});
