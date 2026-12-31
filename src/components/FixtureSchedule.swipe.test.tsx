// @vitest-environment happy-dom
import { Activity } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { fetchFenerbahceFixtures } from '../services/api';
import type { LiveMatchData } from '../types';
import FixtureSchedule from './FixtureSchedule';

vi.mock('../services/api', () => ({
    BACKEND_URL: 'https://test.example.com/api',
    fetchFenerbahceFixtures: vi.fn(),
    fetchMatchSummary: vi.fn(),
}));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('../hooks/useMotmResults', () => ({ useMotmResults: () => ({}) }));

const team = (id: string, name: string) => ({ id, name, shortName: name, abbreviation: name.slice(0, 3), logo: null, score: null, winner: false });
const match = {
    id: '1', source: 'espn', summaryAvailable: false, date: new Date(Date.now() + 86_400_000).toISOString(), timeValid: true,
    competitionName: 'Süper Lig', competitionKey: 'tur.1', competitionGroup: 'league', competitionLabel: 'Süper Lig',
    roundLabel: null, venueName: null, venueCity: null,
    status: { state: 'pre', completed: false, description: '', detail: '', shortDetail: '' },
    homeTeam: team('436', 'Fenerbahçe'), awayTeam: team('9', 'Amed SFK'), isFbHome: true,
    fbTeam: team('436', 'Fenerbahçe'), opponentTeam: team('9', 'Amed SFK'), resultCode: null, resultLabel: null,
};

it('leaves the scroll of the open page alone when a swipe brings the whole season into view', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    vi.mocked(fetchFenerbahceFixtures).mockResolvedValue({ matches: [match] } as never);
    const page = (mode: 'visible' | 'hidden') => <Activity mode={mode}><FixtureSchedule /></Activity>;
    const { rerender } = render(page('visible'));
    await screen.findByText('Amed SFK');
    fireEvent.click(screen.getByRole('tab', { name: 'Tümü' }));
    expect(screen.getByRole('heading', { name: 'Sıradaki maç' })).toBeInTheDocument();

    rerender(page('hidden'));
    rerender(page('visible'));
    expect(scroll).not.toHaveBeenCalled();
});

it('shows the live score of the match being played and opens its match centre', async () => {
    const date = new Date(Date.now() - 3_600_000).toISOString();
    vi.mocked(fetchFenerbahceFixtures).mockResolvedValue({ matches: [{ ...match, date }, { ...match, id: '2', date: new Date(Date.now() + 4 * 86_400_000).toISOString() }] } as never);
    const live = {
        matchId: '99', matchState: 'in', displayClock: "68'", events: [], stats: [],
        homeTeam: { id: '436', name: 'Fenerbahçe', score: '2' }, awayTeam: { id: '9', name: 'Amed SFK', score: '1' }
    } as unknown as LiveMatchData;
    render(<FixtureSchedule liveMatch={live} kickoffMs={Date.parse(date)} />);
    expect(await screen.findByText("68'")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Maç merkezi' }));
    expect(screen.getByRole('dialog', { name: 'Maç Merkezi' })).toBeInTheDocument();
});
