import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchEspnStandings = vi.fn();
const fetchTeamStandings = vi.fn();
const fetchUefaJourney = vi.fn();
const fetchJson = vi.fn();
vi.mock('./standings', () => ({ fetchEspnStandings, fetchTeamStandings }));
vi.mock('./uefa-journey', () => ({ fetchUefaJourney }));
vi.mock('./request-policy', async (original) => ({
    ...await original<typeof import('./request-policy')>(),
    fetchWithSingleRetry: async (url: string) => ({ ok: true, json: async () => fetchJson(url) })
}));

const row = (id: string) => ({ team: { id, name: `Takım ${id}`, logo: '' }, rank: 1 });

describe('club cards', () => {
    let clubs: typeof import('./clubs');
    beforeEach(async () => {
        vi.resetModules();
        vi.resetAllMocks();
        clubs = await import('./clubs');
        fetchEspnStandings.mockResolvedValue({ rows: [row('997')] });
        fetchUefaJourney.mockResolvedValue({
            participation: { competition: { mainSlug: 'uefa.champions', shortName: 'Şampiyonlar Ligi' } }, standings: { rows: [row('102')] }
        });
    });

    it('takes the Süper Lig table first and asks for nothing else', async () => {
        expect(await clubs.fetchClubTable('997')).toMatchObject({ leagueSlug: 'tur.1', row: { team: { id: '997' } } });
        expect(fetchUefaJourney).not.toHaveBeenCalled();
    });

    it('then our European table', async () => {
        expect(await clubs.fetchClubTable('102')).toMatchObject({ leagueSlug: 'uefa.champions', leagueName: 'Şampiyonlar Ligi' });
    });

    it('then the club’s own league, and nothing for a club without a table', async () => {
        fetchJson.mockResolvedValue({ team: { defaultLeague: { slug: 'esp.1', name: 'Spanish LALIGA' } } });
        fetchTeamStandings.mockResolvedValue([row('83')]);
        expect(await clubs.fetchClubTable('83')).toMatchObject({ leagueSlug: 'esp.1', leagueName: 'İspanya Ligi' });
        expect(await clubs.fetchClubTable('84')).toBeNull();
    });

    it('finds a player by name in the squad, and nobody when two fit', async () => {
        const athlete = (id: string, displayName: string) => ({ id, displayName, position: { abbreviation: 'F' }, statistics: { splits: { categories: [{ stats: [{ name: 'totalGoals', value: 8 }] }] } } });
        fetchJson.mockResolvedValue({ athletes: [athlete('1', 'Paul Onuachu'), athlete('2', 'Ali Yılmaz'), athlete('3', 'Can Yılmaz')] });
        expect(await clubs.findClubPlayerId('997', 'Onuachu')).toBe('1');
        expect(await clubs.findClubPlayerId('997', 'Yılmaz')).toBeNull();
        expect(await clubs.fetchClubSquad('997', 'tur.1')).toHaveLength(3);
        expect(fetchJson).toHaveBeenCalledTimes(1);
    });
});
