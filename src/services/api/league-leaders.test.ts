import { afterEach, expect, it, vi } from 'vitest';
import { fetchLeagueLeaders } from './league-leaders';

const leader = (id: string, value: number, teamId = '1') => ({ value, athlete: { id, displayName: `Player ${id}`, team: { id: teamId, displayName: 'Team' } } });

afterEach(() => vi.unstubAllGlobals());

it('reads both lists and gives level players the same place', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify({
        stats: [
            { name: 'goalsLeaders', leaders: [leader('1', 9), leader('2', 7), leader('3', 7), leader('4', 5, '436'), { value: 4 }] },
            { name: 'assistsLeaders', leaders: [leader('5', 3)] }
        ]
    })));
    vi.stubGlobal('fetch', fetchMock);
    const { goals, assists } = await fetchLeagueLeaders('tur.1', 2026);
    expect(goals.map(({ id, place }) => [id, place])).toEqual([['1', 1], ['2', 2], ['3', 2], ['4', 4]]);
    expect(assists).toEqual([{ id: '5', name: 'Player 5', teamId: '1', teamName: 'Team', value: 3, place: 1 }]);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/tur.1/statistics?season=2026');
});

it('fails when ESPN does not answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    await expect(fetchLeagueLeaders('tur.1', 2025)).rejects.toThrow('404');
});
