import { afterEach, expect, it, vi } from 'vitest';
import { fetchAdminLineup } from './admin';

vi.mock('../firebase', () => ({ auth: { currentUser: { getIdToken: async () => 'token' } } }));

afterEach(() => { vi.unstubAllGlobals(); });

it('reads a draft that was saved without players', async () => {
    // The database drops the empty player list.
    const detail = { matchId: 1, lineups: null, draft: { formation: '4-3-3' } };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(detail), { status: 200 })));

    expect((await fetchAdminLineup(1)).draft).toEqual({ formation: '4-3-3', players: [] });
});
