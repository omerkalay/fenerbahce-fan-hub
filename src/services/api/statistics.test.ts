import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({ ref: vi.fn(), get: vi.fn(), onValue: vi.fn() }));
vi.mock('../../utils/fetchWithTimeout', () => ({ fetchWithTimeout: vi.fn() }));

import { fetchWithTimeout } from '../../utils/fetchWithTimeout';
import { fetchPlayerStats } from './statistics';

const mockedFetchWithTimeout = vi.mocked(fetchWithTimeout);

const buildAthlete = (goals: number, assists: number, appearances: number, saves = 0) => ({
    id: '1',
    displayName: 'Talisca',
    statistics: {
        splits: {
            categories: [{
                stats: [
                    { name: 'totalGoals', value: goals },
                    { name: 'goalAssists', value: assists },
                    { name: 'appearances', value: appearances },
                    { name: 'saves', value: saves }
                ]
            }]
        }
    }
});

const buildResponse = (athletes: ReturnType<typeof buildAthlete>[]) => ({
    ok: true,
    json: async () => ({ athletes })
}) as unknown as Response;

const empty = { shots: 0, shotsOnTarget: 0, foulsCommitted: 0, foulsSuffered: 0, offsides: 0, conceded: 0 };

describe('fetchPlayerStats', () => {
    beforeEach(() => {
        mockedFetchWithTimeout.mockReset();
    });

    it('requests and combines league and Europe stats for the selected season', async () => {
        mockedFetchWithTimeout.mockImplementation(async (url) => {
            if (String(url).includes('/tur.1/')) return buildResponse([buildAthlete(3, 2, 12, 9)]);
            if (String(url).includes('/uefa.europa/')) return buildResponse([buildAthlete(4, 1, 8, 2)]);
            if (String(url).includes('/uefa.europa_qual/')) return buildResponse([buildAthlete(0, 0, 1, 3)]);
            return buildResponse([]);
        });

        const players = await fetchPlayerStats(2025);

        expect(mockedFetchWithTimeout).toHaveBeenCalledWith(
            'https://site.web.api.espn.com/apis/site/v2/sports/soccer/tur.1/teams/436/roster?season=2025'
        );
        expect(mockedFetchWithTimeout).toHaveBeenCalledWith(
            'https://site.web.api.espn.com/apis/site/v2/sports/soccer/uefa.europa/teams/436/roster?season=2025'
        );
        expect(mockedFetchWithTimeout).toHaveBeenCalledTimes(7);
        expect(players).toEqual([{
            playerId: '1',
            name: 'Talisca',
            goals: 7,
            assists: 3,
            appearances: 21,
            leagueGoals: 3,
            leagueAssists: 2,
            europaGoals: 4,
            europaAssists: 1,
            leagueDetail: { ...empty, matches: 12, saves: 9 },
            europaDetail: { ...empty, matches: 9, saves: 5 }
        }]);
    });
});
