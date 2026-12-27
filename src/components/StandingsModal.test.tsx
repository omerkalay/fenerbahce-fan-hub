// @vitest-environment happy-dom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CountryPoints, UefaJourneyPayload } from '../types';
import StandingsModal from './StandingsModal';
import { fetchUefaJourney } from '../services/api';

vi.mock('../services/api', () => ({
    fetchUefaJourney: vi.fn(),
    fetchEspnStandings: vi.fn(),
    fetchTodaysLeagueMatches: vi.fn().mockResolvedValue([])
}));

const countryPoints = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn(),
    onValue: vi.fn((_ref, next) => { next({ val: () => countryPoints.value }); return vi.fn(); })
}));

vi.mock('./CustomStandings', () => ({
    default: () => <div>UEFA tablosu</div>
}));

vi.mock('./LeagueRace', () => ({ default: () => null }));
vi.mock('./uefa/EuropeChances', () => ({ default: ({ slug }: { slug: string }) => <div>Şans {slug}</div> }));

const champions = {
    key: 'champions' as const,
    name: 'UEFA Şampiyonlar Ligi',
    shortName: 'Şampiyonlar Ligi',
    mainSlug: 'uefa.champions',
    qualifierSlug: 'uefa.champions_qual',
    qualifierName: 'UEFA Şampiyonlar Ligi Elemeleri'
};

const payload = (mainCompetition: boolean): UefaJourneyPayload => ({
    source: 'ESPN',
    seasonStartYear: 2026,
    lastUpdate: 1,
    stale: false,
    participation: {
        state: mainCompetition ? 'league_phase' : 'qualifying',
        competition: mainCompetition ? champions : null,
        qualifier: champions,
        phaseLabel: mainCompetition ? 'Lig Aşaması' : 'Eleme Play-off Turu'
    },
    standings: mainCompetition ? {
        id: 'champions',
        name: 'UEFA Şampiyonlar Ligi',
        rows: []
    } : null,
    fenerPath: [],
    bracket: mainCompetition ? { competition: champions, stages: [] } : null
});
describe('StandingsModal UEFA journey', () => {
    beforeEach(() => {
        vi.mocked(fetchUefaJourney).mockReset();
        countryPoints.value = null;
    });

    it('fills the phone with the Süper Lig table and keeps a small window on wide screens', () => {
        render(
            <StandingsModal
                visible
                league="superlig"
                initialSeasonStartYear={2026}
                onClose={vi.fn()}
            />
        );

        const surface = screen.getByTestId('standings-modal-surface');
        expect(surface).toHaveClass('h-[100dvh]', 'sm:max-h-[88vh]', 'sm:max-w-2xl');
    });

    it('stays generic during qualifying and shows the current route in plain text', async () => {
        vi.mocked(fetchUefaJourney).mockResolvedValue(payload(false));

        render(
            <StandingsModal
                visible
                league="uefa"
                initialSeasonStartYear={2026}
                onClose={vi.fn()}
            />
        );

        expect(await screen.findByText('Avrupa Yolculuğu')).toBeInTheDocument();
        const surface = screen.getByTestId('standings-modal-surface');
        expect(surface).toHaveClass('h-[100dvh]', 'sm:h-[90vh]');
        expect(surface).not.toHaveClass('sm:h-auto');
        expect(screen.getByText('UEFA Şampiyonlar Ligi Elemeleri · Eleme Play-off Turu')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: "Fener’in Yolu" })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Puan Durumu' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Turnuva Ağacı' })).not.toBeInTheDocument();
    });

    it('uses the exact competition and exposes standings and bracket after qualification', async () => {
        vi.mocked(fetchUefaJourney).mockResolvedValue(payload(true));

        render(
            <StandingsModal
                visible
                league="uefa"
                initialSeasonStartYear={2026}
                onClose={vi.fn()}
            />
        );

        expect(await screen.findByText('Şampiyonlar Ligi')).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Puan Durumu' })).toBeInTheDocument());
        expect(screen.getByRole('button', { name: 'Turnuva Ağacı' })).toBeInTheDocument();
        expect(screen.getByText('UEFA tablosu')).toBeInTheDocument();
    });

    it('offers the chances only while the league phase of this season is played', async () => {
        vi.useFakeTimers({ now: new Date('2026-12-27T12:00:00Z'), toFake: ['Date'] });
        try {
            vi.mocked(fetchUefaJourney).mockResolvedValue(payload(true));
            const { rerender } = render(<StandingsModal visible league="uefa" initialSeasonStartYear={2026} onClose={vi.fn()} />);
            await userEvent.click(await screen.findByRole('button', { name: 'Şansımız' }));
            expect(screen.getByText('Şans uefa.champions')).toBeInTheDocument();

            const knockout = payload(true);
            knockout.participation.state = 'knockout';
            vi.mocked(fetchUefaJourney).mockResolvedValue(knockout);
            rerender(<StandingsModal visible league="uefa" initialSeasonStartYear={2025} onClose={vi.fn()} />);
            await waitFor(() => expect(screen.queryByRole('button', { name: 'Şansımız' })).not.toBeInTheDocument());
        } finally {
            vi.useRealTimers();
        }
    });

    it('drops the chances once our league phase is over, before the first knockout tie is listed', async () => {
        vi.useFakeTimers({ now: new Date('2027-01-29T12:00:00Z'), toFake: ['Date'] });
        try {
            const over = payload(true);
            over.fenerPath = [{
                key: 'league-phase', label: 'Lig Aşaması', competitionKey: 'champions', competitionName: null, status: 'completed',
                matches: [], aggregate: null, winnerTeamId: null, position: 14, points: 12
            }];
            vi.mocked(fetchUefaJourney).mockResolvedValue(over);
            render(<StandingsModal visible league="uefa" initialSeasonStartYear={2026} onClose={vi.fn()} />);
            expect(await screen.findByRole('button', { name: 'Puan Durumu' })).toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'Şansımız' })).not.toBeInTheDocument();
        } finally {
            vi.useRealTimers();
        }
    });

    it('shows the country ranking for its own season only', async () => {
        vi.mocked(fetchUefaJourney).mockResolvedValue(payload(true));
        countryPoints.value = {
            seasonStartYear: 2026,
            updatedAt: 1,
            ranking: [
                { code: 'ned', rank: 1, clubs: 6, season: 10.458, total: 59.187 },
                { code: 'tur', rank: 2, clubs: 5, season: 10.9, total: 56.075 },
                { code: 'gre', rank: 3, clubs: 5, season: 8.1, total: 48.512 }
            ],
            clubs: [{ id: '436', name: 'Fenerbahce', points: 18, played: 12 }, { id: '7914', name: 'Istanbul Basaksehir', points: 0.5, played: 2 }]
        } satisfies CountryPoints;
        const { rerender } = render(<StandingsModal visible league="uefa" initialSeasonStartYear={2026} onClose={vi.fn()} />);

        await userEvent.click(await screen.findByRole('button', { name: 'Ülke Puanı' }));
        expect(screen.getByText('Türkiye 2. sırada')).toBeInTheDocument();
        expect(screen.getByText(/Hollanda 3,112 puan önde, Yunanistan 7,563 puan geride/)).toBeInTheDocument();
        expect(screen.getByText('Bir galibiyet 0,4, bir beraberlik 0,2 puan.')).toBeInTheDocument();
        expect(screen.getByText('Fenerbahçe')).toBeInTheDocument();
        expect(screen.getByText('18,0')).toBeInTheDocument();

        rerender(<StandingsModal visible league="uefa" initialSeasonStartYear={2025} onClose={vi.fn()} />);
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Ülke Puanı' })).not.toBeInTheDocument());
    });
});
