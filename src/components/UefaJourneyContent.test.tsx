// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { UefaBracket, UefaJourneyMatch, UefaPathStage } from '../types';
import {
    buildBracketLayout,
    getBracketCanvasHeight,
    UEFA_BRACKET_DENSITIES,
    UEFA_BRACKET_STAGE_SPECS,
} from '../utils/uefaBracketLayout';
import { UefaBracketView } from './UefaJourneyContent';
import UefaPathView from './uefa/UefaPathView';

const match: UefaJourneyMatch = {
    id: 'match-1',
    date: '2026-08-12T19:00:00Z',
    seasonYear: 2026,
    competitionKey: 'champions',
    competitionName: 'UEFA Şampiyonlar Ligi Elemeleri',
    competitionSlug: 'uefa.champions_qual',
    qualifying: true,
    stageKey: 'qualifying-third-round',
    stageLabel: '3. Eleme Turu',
    status: { state: 'post', completed: true, detail: 'MS' },
    homeTeam: {
        id: '436', name: 'Fenerbahce', shortName: 'Fenerbahce', abbreviation: 'FEN', logo: null, score: '2'
    },
    awayTeam: {
        id: '999', name: 'Besiktas', shortName: 'Besiktas', abbreviation: 'BJK', logo: null, score: '1'
    },
    notes: []
};

describe('UefaPathView', () => {
    it('shows each match as the opponent and the result', () => {
        const stages: UefaPathStage[] = [{
            key: 'qualifying-third-round',
            label: '3. Eleme Turu',
            competitionKey: 'champions',
            competitionName: 'UEFA Şampiyonlar Ligi Elemeleri',
            status: 'transferred',
            matches: [match],
            aggregate: { '436': 2, '999': 1 },
            winnerTeamId: '436',
            position: null,
            points: null
        }];

        render(<UefaPathView stages={stages} />);

        expect(screen.getByText('3. Eleme Turu')).toBeInTheDocument();
        expect(screen.getByText('Alt kulvara geçti')).toBeInTheDocument();
        expect(screen.getByText('2-1')).toBeInTheDocument();
        expect(screen.getByText('İç saha')).toBeInTheDocument();
        expect(screen.getByText('Beşiktaş')).toBeInTheDocument();
        expect(screen.getByText('UEFA Şampiyonlar Ligi Elemeleri · Toplam 2-1')).toBeInTheDocument();
        expect(screen.getByAltText('Besiktas logosu')).toHaveAttribute(
            'src',
            'https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/999.png&w=128&h=128'
        );
    });

    it('always presents aggregate scores from Fenerbahce perspective', () => {
        const stages: UefaPathStage[] = [{
            key: 'qualifying-third-round',
            label: '3. Eleme Turu',
            competitionKey: 'champions',
            competitionName: 'UEFA Şampiyonlar Ligi Elemeleri',
            status: 'completed',
            matches: [],
            aggregate: { '999': 4, '436': 6 },
            winnerTeamId: '436',
            position: null,
            points: null
        }];

        render(<UefaPathView stages={stages} />);

        expect(screen.getByText(/Toplam 6-4/)).toBeInTheDocument();
    });

    it('shows a dash instead of 0-0 before kick-off and keeps the round status white', () => {
        render(<UefaPathView stages={[{
            key: 'league-phase',
            label: 'Lig Aşaması',
            competitionKey: 'europa',
            competitionName: 'UEFA Avrupa Ligi',
            status: 'active',
            matches: [{
                ...match,
                date: '2027-01-20T17:45:00Z',
                status: { state: 'pre', completed: false, detail: null },
                homeTeam: { ...match.homeTeam, score: '0' },
                awayTeam: { ...match.awayTeam, score: '0' },
            }],
            aggregate: null,
            winnerTeamId: null,
            position: 17,
            points: 9,
        }]} />);

        expect(screen.getByText('-')).toBeInTheDocument();
        expect(screen.queryByText('0-0')).not.toBeInTheDocument();
        expect(screen.getByText('İç saha · 20:45')).toHaveTextContent('20:45TSİ');
        expect(screen.getByText('Devam ediyor')).toHaveClass('text-white');
    });

    it('leaves out the rounds that will not be played after elimination', () => {
        const stages: UefaPathStage[] = [
            {
                key: 'round-of-16',
                label: 'Son 16',
                competitionKey: 'europa',
                competitionName: 'UEFA Avrupa Ligi',
                status: 'eliminated',
                matches: [],
                aggregate: { '436': 3, '999': 3 },
                winnerTeamId: '999',
                position: null,
                points: null,
            },
            {
                key: 'quarterfinals',
                label: 'Çeyrek Final',
                competitionKey: 'europa',
                competitionName: 'UEFA Avrupa Ligi',
                status: 'locked',
                matches: [],
                aggregate: null,
                winnerTeamId: null,
                position: null,
                points: null,
            },
        ];

        render(<UefaPathView stages={stages} />);

        expect(screen.getByText('Elendi')).toBeInTheDocument();
        expect(screen.queryByText(/Çeyrek Final/)).not.toBeInTheDocument();
    });
});

describe('UefaBracketView', () => {
    it('renders every knockout round in one connected bracket canvas', () => {
        const bracket: UefaBracket = {
            competition: {
                key: 'champions',
                name: 'UEFA Şampiyonlar Ligi',
                shortName: 'Şampiyonlar Ligi',
                mainSlug: 'uefa.champions',
                qualifierSlug: 'uefa.champions_qual',
                qualifierName: 'UEFA Şampiyonlar Ligi Elemeleri'
            },
            stages: [
                {
                    key: 'knockout-playoff',
                    label: 'Eleme Play-off’u',
                    ties: [{
                        id: 'tie-1',
                        stageKey: 'knockout-playoff',
                        stageLabel: 'Eleme Play-off’u',
                        teams: [match.homeTeam, match.awayTeam],
                        legs: [match],
                        aggregate: { '436': 2, '999': 1 },
                        winnerTeamId: '436',
                        status: 'completed',
                        nextTieId: 'tie-2'
                    }]
                },
                {
                    key: 'round-of-16',
                    label: 'Son 16',
                    ties: [{
                        id: 'tie-2',
                        stageKey: 'round-of-16',
                        stageLabel: 'Son 16',
                        teams: [
                            { ...match.homeTeam, name: 'Fenerbahce' },
                            { ...match.awayTeam, id: '888', name: 'Roma', shortName: 'Roma' }
                        ],
                        legs: [],
                        aggregate: null,
                        winnerTeamId: null,
                        status: 'upcoming',
                        nextTieId: null
                    }]
                }
            ]
        };

        const layout = buildBracketLayout(bracket);
        expect(layout.map((stage) => stage.ties.length)).toEqual([8, 8, 4, 2, 1]);
        expect(layout[0].ties[0]?.id).toBe('tie-1');
        expect(layout[1].ties[0]?.id).toBe('tie-2');

        render(<UefaBracketView bracket={bracket} />);

        expect(screen.getByLabelText('UEFA turnuva ağacı')).toBeInTheDocument();
        UEFA_BRACKET_STAGE_SPECS.forEach((stage) => {
            expect(screen.getByText(stage.label)).toBeInTheDocument();
        });
        expect(screen.getByText('Roma')).toBeInTheDocument();
        expect(screen.getAllByText('Kura bekleniyor')).toHaveLength(21);
        expect(screen.getByTestId('bracket-connector')).toHaveAttribute('stroke', '#facc15');
    });

    it('opens on the last Fenerbahçe round on a phone and moves between rounds', () => {
        vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
        const team = (id: string, name: string) => ({ id, name, shortName: name, abbreviation: null, logo: null });
        const tie = (id: string, stageKey: string, teams: ReturnType<typeof team>[], nextTieId: string | null) => ({
            id, stageKey, stageLabel: stageKey, teams, legs: [], aggregate: { [teams[0].id]: 3, [teams[1].id]: 1 },
            winnerTeamId: teams[0].id, status: 'completed' as const, nextTieId,
        });
        render(<UefaBracketView bracket={{
            competition: {} as UefaBracket['competition'],
            stages: [
                { key: 'round-of-16', label: 'Son 16', ties: [tie('r1', 'round-of-16', [team('436', 'Fenerbahce'), team('2', 'Roma')], 'q1')] },
                { key: 'quarterfinals', label: 'Çeyrek Final', ties: [tie('q1', 'quarterfinals', [team('3', 'Lazio'), team('4', 'Ajax')], null)] },
            ],
        }} />);

        expect(screen.getByRole('tab', { name: 'Son 16' })).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByText('Roma')).toBeInTheDocument();
        expect(screen.getByText('Lazio')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('tab', { name: 'Final' }));
        expect(screen.getByText('Final eşleşmeleri henüz belli değil.')).toBeInTheDocument();
        vi.unstubAllGlobals();
    });

    it('shows the complete 8/8/4/2/1 draw skeleton before ties are published', () => {
        render(<UefaBracketView bracket={null} />);

        expect(screen.getAllByText('Kura bekleniyor')).toHaveLength(23);
        expect(screen.queryByTestId('bracket-connector')).not.toBeInTheDocument();
        expect(getBracketCanvasHeight(UEFA_BRACKET_DENSITIES.desktop)).toBe(856);
    });
});
