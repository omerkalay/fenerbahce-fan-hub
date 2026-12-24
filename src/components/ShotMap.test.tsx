// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ShotMap from './ShotMap';
import type { MatchShot } from '../types';

afterEach(cleanup);

const shot = (clock: string, player: string, result: MatchShot['result'], extra: Partial<MatchShot> = {}): MatchShot => ({
    clock, player, result, team: '436', x: 90, y: 50, ...extra,
});
const home = { id: 364, name: 'Liverpool' };
const away = { id: '436', name: 'Fenerbahçe' };
const shots = [
    shot("10'", 'Mason Greenwood', 'saved', { x: 80, y: 30 }),
    shot("29'", 'Archie Brown', 'goal', { isPenalty: true }),
    shot("44'", 'Romelu Lukaku', 'off', { x: 75, y: 80 }),
    shot("50'", 'Alexander Isak', 'blocked', { team: '364' }),
];

describe('ShotMap', () => {
    it('renders nothing without positions', () => {
        const { container, rerender } = render(<ShotMap shots={null} homeTeam={home} awayTeam={away} />);
        expect(container.innerHTML).toBe('');
        rerender(<ShotMap shots={[]} homeTeam={home} awayTeam={away} />);
        expect(container.innerHTML).toBe('');
    });

    it('opens on Fenerbahçe with the last goal and steps through the shots', () => {
        render(<ShotMap shots={shots} homeTeam={home} awayTeam={away} />);
        expect(screen.getAllByRole('button')[0].textContent).toBe('Fenerbahçe');
        expect(screen.getByRole('img', { name: 'Fenerbahçe: 3 şut' })).toBeTruthy();
        expect(screen.getByText('Archie Brown')).toBeTruthy();
        expect(screen.getByText('Penaltı · Gol')).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Sonraki şut' }));
        expect(screen.getByText('Romelu Lukaku')).toBeTruthy();
        expect((screen.getByRole('button', { name: 'Sonraki şut' }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('picks the shot nearest to the tap', () => {
        render(<ShotMap shots={shots} homeTeam={home} awayTeam={away} />);
        const map = screen.getByRole('img', { name: 'Fenerbahçe: 3 şut' });
        vi.spyOn(map, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 680, height: 460 } as DOMRect);
        fireEvent.click(map, { clientX: 470, clientY: 250 });
        expect(screen.getByText('Mason Greenwood')).toBeTruthy();
        expect(screen.getByText('Kaleci kurtardı')).toBeTruthy();
    });

    it('keeps the picked shot when a live update adds an earlier one', () => {
        const { rerender } = render(<ShotMap shots={shots} homeTeam={home} awayTeam={away} />);
        fireEvent.click(screen.getByRole('button', { name: 'Önceki şut' }));
        rerender(<ShotMap shots={[shot("5'", 'Fred', 'off'), ...shots]} homeTeam={home} awayTeam={away} />);
        expect(screen.getByText('Mason Greenwood')).toBeTruthy();
    });

    it('switches to the opponent and copes with a team without shots', () => {
        const { rerender } = render(<ShotMap shots={shots} homeTeam={home} awayTeam={away} />);
        fireEvent.click(screen.getByRole('button', { name: 'Liverpool' }));
        expect(screen.getByText('Alexander Isak')).toBeTruthy();
        expect(screen.getByText('Savunmadan döndü')).toBeTruthy();
        rerender(<ShotMap shots={shots.slice(0, 3)} homeTeam={home} awayTeam={away} />);
        expect(screen.getByText('Henüz şut yok')).toBeTruthy();
    });
});
