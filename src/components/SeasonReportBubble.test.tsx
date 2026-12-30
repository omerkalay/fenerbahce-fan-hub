// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { StandingsRow } from '../types';
import type { SeasonReportKind } from '../utils/seasonReport';
import type { SeasonReportState } from '../hooks/useSeasonReport';

let user: { uid: string } | null = null;
let result: SeasonReportState;
vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ user }) }));
vi.mock('../hooks/useSeasonReport', () => ({ useSeasonReport: () => result }));
vi.mock('../hooks/useFanProfile', () => ({
    useFanProfile: () => ({ profile: { known: 9, played: 16, exact: 3, bestStreak: 4, rank: 2, points: 31.5, xiAverage: 8.44 }, bestMonth: { key: '2026-10', points: 9 } })
}));
vi.mock('../hooks/useRankGuesses', () => ({ useRankGuesses: () => [{ round: 'winter', rank: 1 }] }));

const { default: SeasonReportBubble } = await import('./SeasonReportBubble');

const open = async (kind: SeasonReportKind = 'half') => {
    const name = kind === 'half' ? 'Devre Arası Karnesi' : 'Sezon Karnesi';
    render(<SeasonReportBubble kind={kind} seasonStartYear={2026} />);
    fireEvent.click(screen.getByRole('button', { name }));
    return screen.findByRole('dialog', { name });
};

describe('SeasonReportBubble', () => {
    beforeEach(() => {
        localStorage.clear();
        user = null;
        result = {
            state: 'ready',
            squad: [],
            summary: null,
            awards: [],
            report: {
                played: 28, wins: 14, draws: 9, losses: 5, goalsFor: 56, goalsAgainst: 31, cleanSheets: 12,
                scorers: [{ count: 15, names: ['Mason Greenwood'] }, { count: 5, names: ['Oğuz Aydın', 'Talisca'] }],
                assists: [{ count: 11, names: ['Talisca'] }],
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

    it('tells the whole season, then the fan’s place in Tahmin Ligi', async () => {
        user = { uid: 'fan' };
        localStorage.setItem('fb_seen_season_report', '2026');
        if (result.state !== 'ready') throw new Error('No report.');
        result = {
            ...result,
            summary: {
                league: { rank: 1, points: 88, wins: 27, draws: 7, losses: 0, goalsFor: 90, goalsAgainst: 20 } as StandingsRow,
                played: 55, wins: 35, draws: 12, losses: 8, competitions: 'Süper Lig, Avrupa ve kupa maçları',
                cups: [{ name: 'Türkiye Kupası', stage: 'Kazandık' }]
            },
            awards: [{ count: 6, names: ['Fred'] }]
        };
        await open('full');
        const seen = ['olduk, şampiyonuz', 'Kazandık', 'Mason Greenwood', 'Talisca', 'Eyüpspor', 'En çok ilk 11’de oynayan', 'Fred', 'maçın sonucunu bildin', 'sıradasın'];
        for (const text of seen) {
            expect(screen.getByText(text)).toBeTruthy();
            if (text !== 'sıradasın') fireEvent.keyDown(document, { key: 'ArrowRight' });
        }
        expect(screen.getByText('Ekim, 9 puan')).toBeTruthy();
        expect(screen.getByText('Ortalama 8,4 doğru')).toBeTruthy();
        expect(screen.getByText('1. oluruz')).toBeTruthy();
        expect(localStorage.getItem('fb_seen_season_report')).toBe('2026-full');
    });

    it('tells the year without the predictions of a season and remembers it on its own', async () => {
        user = { uid: 'fan' };
        if (result.state !== 'ready') throw new Error('No report.');
        const best = { month: 10, wins: 4, draws: 1, losses: 0 };
        result = { ...result, report: { ...result.report, months: { all: [{ month: 9, wins: 2, draws: 1, losses: 3 }, best], best } } };
        render(<SeasonReportBubble kind="year" seasonStartYear={2026} />);
        fireEvent.click(screen.getByRole('button', { name: '2026 Özeti' }));
        await screen.findByRole('dialog', { name: '2026 Özeti' });
        for (const text of ['2026 yılında', '5 maçta 4 galibiyet', 'Mason Greenwood', 'Eyüpspor', 'Milan Škriniar']) {
            expect(screen.getByText(text)).toBeTruthy();
            fireEvent.keyDown(document, { key: 'ArrowRight' });
        }
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(localStorage.getItem('fb_seen_season_report_year')).toBe('2026');
        expect(localStorage.getItem('fb_seen_season_report')).toBeNull();
    });

    it('says so when the data cannot be loaded', async () => {
        result = { state: 'error' };
        await open();
        await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('yüklenemedi'));
    });
});
