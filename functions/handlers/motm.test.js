import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const config = await import('../config.js');

let ballot = null;
let state = null;
const mockTransaction = vi.fn(async (update) => {
    state = update(state);
    return { snapshot: { val: () => state } };
});
const matchRef = {
    child: (path) => (path === 'ballot'
        ? { once: async () => ({ val: () => ballot }) }
        : { transaction: mockTransaction })
};
const mockVerifyIdToken = vi.fn();
config.db.ref = vi.fn(() => matchRef);
Object.defineProperty(config.admin, 'auth', {
    value: () => ({ verifyIdToken: mockVerifyIdToken }),
    writable: true,
    configurable: true
});

const { handleMotmVote } = await import('./motm.js');

const makeReq = (body) => ({ method: 'POST', headers: { authorization: 'Bearer token' }, body });
const makeRes = () => {
    const res = {
        statusCode: 200,
        body: null,
        status(code) { res.statusCode = code; return res; },
        json(value) { res.body = value; return res; },
        set() { return res; }
    };
    return res;
};

describe('handleMotmVote', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockVerifyIdToken.mockResolvedValue({ uid: 'fan-1' });
        const now = Date.now();
        ballot = {
            opensAt: now - 1000,
            closesAt: now + 60_000,
            candidates: [{ key: '9', name: 'Striker Nine' }, { key: '7', name: 'Winger Seven' }]
        };
        state = null;
    });

    it('records one vote for a player who played', async () => {
        const res = makeRes();
        await handleMotmVote(makeReq({ matchId: '700001', playerKey: '9' }), res);
        expect(res.statusCode).toBe(200);
        expect(res.body).toMatchObject({ userVote: '9', votes: { 9: 1 }, totalVotes: 1, alreadyVoted: false });
    });

    it('keeps the first vote when the same fan votes again', async () => {
        await handleMotmVote(makeReq({ matchId: '700001', playerKey: '9' }), makeRes());
        const res = makeRes();
        await handleMotmVote(makeReq({ matchId: '700001', playerKey: '7' }), res);
        expect(res.body).toMatchObject({ alreadyVoted: true, userVote: '9', totalVotes: 1 });
    });

    it('rejects a player who did not play', async () => {
        const res = makeRes();
        await handleMotmVote(makeReq({ matchId: '700001', playerKey: '30' }), res);
        expect(res.statusCode).toBe(400);
        expect(mockTransaction).not.toHaveBeenCalled();
    });

    it('rejects votes after the ballot closes', async () => {
        ballot.closesAt = Date.now() - 1;
        const res = makeRes();
        await handleMotmVote(makeReq({ matchId: '700001', playerKey: '9' }), res);
        expect(res.statusCode).toBe(409);
    });

    it('rejects malformed match ids and missing ballots', async () => {
        const invalid = makeRes();
        await handleMotmVote(makeReq({ matchId: '../x', playerKey: '9' }), invalid);
        expect(invalid.statusCode).toBe(400);

        ballot = null;
        const missing = makeRes();
        await handleMotmVote(makeReq({ matchId: '700001', playerKey: '9' }), missing);
        expect(missing.statusCode).toBe(404);
    });
});
