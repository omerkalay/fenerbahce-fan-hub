import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { buildPredictorShareId, publishMatchPredictor } = await import('./matchPredictor.js');
const { SHARE_ID_PATTERN, createShare } = await import('./shares.js');

const HOUR = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 24, 20, 0);
const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]).toString('base64')}`;
const meta = { opponentName: 'Konyaspor', fenerbahceIsHome: true };

const createDatabase = (initial = {}) => {
    const data = structuredClone(initial);
    const read = (path) => path.split('/').filter(Boolean).reduce((node, key) => node?.[key], data);
    const ref = (path = '') => ({
        once: async () => ({ val: () => read(path) ?? null }),
        update: async (updates) => Object.entries(updates).forEach(([key, value]) => {
            const keys = key.split('/');
            const last = keys.pop();
            keys.reduce((node, part) => (node[part] ??= {}), data)[last] = structuredClone(value);
        })
    });
    return { data, ref };
};

const match = (entries, xiEntries, { scored = true, xiScored = true } = {}) => createDatabase({
    predictions: {
        matches: { 7: { meta, entries, ...(scored ? { result: { fenerbahce: 2, opponent: 1 } } : {}) } },
        xi: { matches: { 7: { meta, entries: xiEntries, ...(xiScored ? { result: { predictions: 1 } } : {}) } } }
    }
});
const publish = (database, extra = {}) => publishMatchPredictor({ matchId: 7, database, now: NOW, ...extra });

describe('publishMatchPredictor', () => {
    it('adds half of the lineup points to the score points and shares the best fan', async () => {
        const database = match(
            { a: { name: 'Ali K.', points: 3 }, b: { name: 'Banu T.', points: 1 } },
            { b: { name: 'Banu T.', points: 11, correct: 9 } }
        );
        const share = await publish(database);
        expect(share).toMatchObject({
            kind: 'predictor',
            hasImage: false,
            expiresAt: NOW + 24 * HOUR,
            predictor: {
                winners: [{ name: 'Banu T.', points: 6.5, scorePoints: 1, xiPoints: 5.5, xiCorrect: 9 }],
                others: 0, participants: 2, opponentName: 'Konyaspor', fenerbahce: 2, opponent: 1
            }
        });
        expect(share.id).toMatch(SHARE_ID_PATTERN);
        expect(database.data.shares.items[share.id]).toEqual(share);
    });

    it('prefers an exact score on level points, then shares the card', async () => {
        const exact = await publish(match(
            { a: { name: 'Ali K.', points: 3 }, b: { name: 'Banu T.', points: 1 } },
            { b: { name: 'Banu T.', points: 4, correct: 4 } }
        ));
        expect(exact.predictor.winners.map((winner) => winner.name)).toEqual(['Ali K.']);

        const level = Object.fromEntries(['Eda', 'Can', 'Ali', 'Banu', 'Deniz'].map((name) => [name, { name, points: 3 }]));
        const shared = await publish(match(level, null));
        expect(shared.predictor.winners.map((winner) => winner.name)).toEqual(['Ali', 'Banu', 'Can']);
        expect(shared.predictor.others).toBe(2);
    });

    it('waits until both games are scored unless polling is ending', async () => {
        const database = match({ a: { name: 'Ali K.', points: 3 } }, { b: { name: 'Banu T.' } }, { xiScored: false });
        expect(await publish(database)).toBeNull();
        expect((await publish(database, { force: true })).predictor.winners[0].name).toBe('Ali K.');
    });

    it('uses the match score when only lineups were predicted', async () => {
        const database = match(null, { b: { name: 'Banu T.', points: 6, correct: 6 } }, { scored: false });
        const { predictor } = await publish(database, { finalScore: { fenerbahce: '0', opponent: '3' } });
        expect(predictor).toMatchObject({ points: 3, fenerbahce: 0, opponent: 3 });
        expect(predictor.winners[0].scorePoints).toBeNull();
    });

    it('shares nothing when nobody scored or predicted', async () => {
        expect(await publish(match({ a: { name: 'Ali K.', points: 0 } }, null))).toBeNull();
        expect(await publish(createDatabase())).toBeNull();
    });

    it('posts once, also after an admin removed the card', async () => {
        const database = match({ a: { name: 'Ali K.', points: 3 } }, null);
        const { id } = await publish(database);
        delete database.data.shares.items[id];
        expect(await publish(database, { force: true })).toBeNull();
        expect(database.data.shares.items).toEqual({});
        expect(buildPredictorShareId(7)).toBe(buildPredictorShareId('7'));
    });

    it('does not take one of the ten admin places', async () => {
        const items = Object.fromEntries(Array.from({ length: 9 }, (_, index) => [`s${index}`, { kind: 'image', expiresAt: NOW + HOUR }]));
        items.card = { kind: 'predictor', expiresAt: NOW + HOUR };
        const body = { kind: 'image', caption: '', notify: false, image: JPEG, thumb: JPEG };
        expect((await createShare({ body, database: createDatabase({ shares: { items } }), messaging: {}, now: NOW })).share).toBeTruthy();
    });
});
