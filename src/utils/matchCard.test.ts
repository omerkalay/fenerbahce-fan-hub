import { describe, expect, it } from 'vitest';
import { buildDevLiveSimulation } from '../dev/liveMatchSimulation';
import { buildMatchCard, findPredictionByKickoff, type MatchCardSource } from './matchCard';

const kickoffAt = Date.UTC(2026, 11, 16, 20);
const match = buildDevLiveSimulation('finished').liveMatchData;
const source = (overrides: Partial<MatchCardSource> = {}): MatchCardSource => ({
    match,
    competition: 'Şampiyonlar Ligi',
    kickoffAt,
    winner: null,
    prediction: null,
    findPhoto: () => null,
    ...overrides
});
const winner = { winnerKey: 'p9', winnerName: 'Kerem Akturkoglu', votes: 14, totalVotes: 22 };

describe('match card', () => {
    it('lists the score, the scorers and the red cards', () => {
        const card = buildMatchCard(source());
        expect([card.home.score, card.away.score, card.date]).toEqual(['3', '2', '16 Aralık 2026']);
        expect(card.home.rows.map((line) => line.name)).toEqual(['Talisca', 'Aktürkoğlu', 'En-Nesyri']);
        expect(card.away.rows.filter((line) => line.isRedCard)).toHaveLength(1);
    });

    it('gives every goal its own row until a side has more than the picture holds', () => {
        const teamId = String(match.homeTeam?.id);
        const goals = (minutes: number[]) => minutes.map((minute) => ({ player: 'Anderson Talisca', team: teamId, clock: String(minute), isGoal: true }));
        const rows = (minutes: number[]) => buildMatchCard(source({ match: { ...match, events: goals(minutes) } as typeof match })).home.rows;
        expect(rows([18, 57]).map((row) => row.minute)).toEqual(["18'", "57'"]);
        expect(rows([1, 2, 3, 4, 5, 6, 7])).toHaveLength(1);
        expect(rows([1, 2, 3, 4, 5, 6, 7])[0].minute).toContain("6', 7'");
    });

    it('says how a match without a winner after extra time was decided', () => {
        expect(buildMatchCard(source()).ending).toBe('Maç Sonu');
        expect(buildMatchCard(source({ match: { ...match, shootout: { home: 3, away: 5 } } })).ending).toBe('Penaltılar 3-5');
    });

    it('shows the best rated player, also once a vote winner is known', () => {
        expect(buildMatchCard(source({ winner })).player)
            .toMatchObject({ label: "Fenerbahçe'nin en iyisi", name: 'Kerem Aktürkoğlu', value: '8,6', note: '1 gol, 1 asist' });
    });

    it('falls back to the vote winner without ratings, then to no player', () => {
        const unrated = { ...match, lineups: null };
        expect(buildMatchCard(source({ match: unrated, winner })).player).toMatchObject({ label: 'Maçın Oyuncusu', value: '%64' });
        expect(buildMatchCard(source({ match: unrated })).player).toBeNull();
    });

    it('leaves the prediction out when there is none and grades it otherwise', () => {
        const grade = (fenerbahce: number, opponent: number) => buildMatchCard(source({ prediction: { fenerbahce, opponent } })).prediction;
        expect(buildMatchCard(source()).prediction).toBeNull();
        expect(grade(3, 2)).toEqual({ score: '3-2', result: 'Tam skor' });
        expect(grade(1, 0)).toEqual({ score: '1-0', result: 'Doğru sonuç' });
        expect(grade(0, 0)).toEqual({ score: '0-0', result: 'Tutmadı' });
    });

    it('uses the awarded points, which leave extra time out', () => {
        expect(buildMatchCard(source({ prediction: { fenerbahce: 2, opponent: 2, points: 3 } })).prediction)
            .toEqual({ score: '2-2', result: 'Tam skor' });
    });

    it('writes an away prediction in the order of the score', () => {
        const away = { ...match, homeTeam: match.awayTeam, awayTeam: match.homeTeam };
        expect(buildMatchCard(source({ match: away, prediction: { fenerbahce: 3, opponent: 2 } })).prediction)
            .toEqual({ score: '2-3', result: 'Tam skor' });
    });

    it('finds a past prediction by its kickoff', () => {
        const history = {
            a: { fenerbahce: 1, opponent: 1, kickoffAt: kickoffAt - 4 * 24 * 60 * 60 * 1000 },
            b: { fenerbahce: 2, opponent: 0, kickoffAt: kickoffAt + 5 * 60 * 1000 }
        };
        expect(findPredictionByKickoff(history, kickoffAt)).toEqual({ fenerbahce: 2, opponent: 0 });
        expect(findPredictionByKickoff(history, kickoffAt + 9 * 24 * 60 * 60 * 1000)).toBeNull();
        expect(findPredictionByKickoff(null, kickoffAt)).toBeNull();
    });

    it('waits for the awarded points after extra time', () => {
        const grade = (changes: object, points?: number) => buildMatchCard(source({
            match: { ...match, ...changes } as typeof match, prediction: { fenerbahce: 2, opponent: 2, points }
        })).prediction;
        const goal = (clock: string) => ({ events: [{ player: 'Anderson Talisca', team: '1', clock, isGoal: true }] });
        expect(grade({ shootout: { home: 3, away: 5 } })).toBeNull();
        expect(grade(goal("104'"))).toBeNull();
        // Its minute can still turn out to be in extra time.
        expect(grade(goal(''))).toBeNull();
        expect(grade(goal("104'"), 3)).toEqual({ score: '2-2', result: 'Tam skor' });
        expect(grade(goal("90'+4'"))).toEqual({ score: '2-2', result: 'Tutmadı' });
    });
});
