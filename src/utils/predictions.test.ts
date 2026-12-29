import { describe, expect, it } from 'vitest';
import { CAREER_BADGES, buildCareerStats, earnedBadges, formatMonthKey, getMonthKey, getRecentMonthKeys, isPredictableMatch, isXiPredictableMatch, predictionPoints, rankLeaderboard } from './predictions';
import { buildContributionMap, listPostMatchStandouts } from './lineupContributions';
import type { MatchData, TeamLineup } from '../types';

describe('predictions helpers', () => {
    it('scores 3 for exact, 1 for result', () => {
        expect(predictionPoints({ fenerbahce: 2, opponent: 1 }, { fenerbahce: 2, opponent: 1 })).toBe(3);
        expect(predictionPoints({ fenerbahce: 1, opponent: 0 }, { fenerbahce: 2, opponent: 1 })).toBe(1);
        expect(predictionPoints({ fenerbahce: 1, opponent: 1 }, { fenerbahce: 2, opponent: 1 })).toBe(0);
    });

    it('offers predictions for league and UEFA matches only', () => {
        const withTournament = (name: string, id = 1) => ({ tournament: { name, uniqueTournament: { id, name } } }) as unknown as MatchData;
        expect(isPredictableMatch(withTournament('Trendyol Süper Lig'))).toBe(true);
        expect(isPredictableMatch(withTournament('UEFA Europa League'))).toBe(true);
        expect(isPredictableMatch(withTournament('Türkiye Kupası', 96))).toBe(true);
        expect(isXiPredictableMatch(withTournament('Türkiye Kupası', 96))).toBe(false);
        expect(isPredictableMatch(withTournament('TFF Süper Kupa', 505))).toBe(true);
        expect(isXiPredictableMatch(withTournament('TFF Süper Kupa', 505))).toBe(false);
    });

    it('ranks by points, then exact scores, sharing ranks on equal records', () => {
        const ranked = rankLeaderboard({
            a: { name: 'A', points: 7, exact: 2, played: 3 },
            b: { name: 'B', points: 7, exact: 1, played: 3 },
            c: { name: 'C', points: 7, exact: 1, played: 3 },
            d: { name: 'D', points: 0, exact: 0, played: 0 }
        });
        expect(ranked.map((entry) => [entry.uid, entry.rank])).toEqual([['a', 1], ['b', 2], ['c', 2]]);
    });

    it('awards badges from exact scores, streaks, games and the lead', () => {
        const [leader, other] = rankLeaderboard({
            a: { name: 'A', points: 20, exact: 5, played: 10, streak: 2, bestStreak: 5 },
            b: { name: 'B', points: 2, exact: 0, played: 2, streak: 2, bestStreak: 2 }
        });
        expect(earnedBadges(leader).map((badge) => badge.id)).toEqual(['first-exact', 'oracle', 'streak-3', 'streak-5', 'loyal', 'leader']);
        expect(earnedBadges(other)).toEqual([]);
    });

    it('adds career records across seasons and counts finished titles', () => {
        const past = rankLeaderboard({ me: { name: 'Me', points: 120, exact: 9, played: 34, bestStreak: 7 }, other: { name: 'O', points: 80, exact: 3, played: 30 } });
        const current = rankLeaderboard({ other: { name: 'O', points: 50, exact: 1, played: 12 }, me: { name: 'Me', points: 140, exact: 7, played: 20, bestStreak: 10 } });
        const career = buildCareerStats([{ startYear: 2026, entries: past }, { startYear: 2027, entries: current }], 'me', 2027);
        expect(career).toEqual({ points: 260, exact: 16, played: 54, bestStreak: 10, seasons: 2, titles: 1 });
        expect(CAREER_BADGES.filter((badge) => badge.earned(career)).map((badge) => badge.id))
            .toEqual(['career-veteran', 'career-sniper', 'career-record', 'career-hunter', 'career-champion']);
        expect(buildCareerStats([{ startYear: 2027, entries: current }], 'me', 2027).titles).toBe(0);
    });

    it('builds Istanbul month keys and Turkish month names', () => {
        expect(getMonthKey(Date.UTC(2026, 10, 30, 22, 30))).toBe('2026-12');
        expect(getRecentMonthKeys(Date.UTC(2027, 0, 10))).toEqual(['2027-01', '2026-12']);
        expect(formatMonthKey('2026-12')).toBe('Aralık');
    });
});

describe('lineup contributions', () => {
    const lineup: TeamLineup = {
        teamId: '436',
        teamName: 'Fenerbahce',
        formation: '4-2-3-1',
        starters: [
            { name: 'Striker Nine', jersey: '9', position: 'F', rating: 8.4 },
            { name: 'Winger Seven', jersey: '7', position: 'M', rating: 7.1 },
            { name: 'Keeper One', jersey: '1', position: 'G' }
        ],
        bench: [{ name: 'Sub Twenty', jersey: '20', position: 'F', rating: 6.8 }, { name: 'Unused', jersey: '30', position: 'D', rating: 6 }],
        substitutions: [{ minute: "70'", playerIn: 'Sub Twenty', playerOut: 'Winger Seven' }]
    };
    const events = [
        { clock: "10'", player: 'Striker Nine', assist: 'Winger Seven', team: '436', isGoal: true },
        { clock: "50'", player: 'Striker Nine', team: '436', isGoal: true },
        { clock: "60'", player: 'Other Player', team: '999', isGoal: true, isOwnGoal: true }
    ];

    it('counts goals and assists for one team', () => {
        const map = buildContributionMap(events, '436');
        expect(map.get('striker nine')).toEqual({ goals: 2, assists: 0 });
        expect(map.get('winger seven')).toEqual({ goals: 0, assists: 1 });
        expect(map.has('other player')).toBe(false);
    });

    it('lists rated players who played, best first', () => {
        const standouts = listPostMatchStandouts(lineup, events);
        expect(standouts.map((entry) => entry.player.jersey)).toEqual(['9', '7', '20']);
        expect(standouts[0].contribution).toEqual({ goals: 2, assists: 0 });
    });
});
