import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({
    projectId: 'test-dummy',
    databaseURL: 'https://test-dummy.firebaseio.com'
});
process.env.GCLOUD_PROJECT = 'test-dummy';

const { enforceRateLimit, getClientAddress, resolveRateLimitProfile } = await import('./middleware.js');

const makeRes = () => {
    const res = {
        statusCode: 200,
        status(code) { res.statusCode = code; return res; },
        json() { return res; },
        set() { return res; }
    };
    return res;
};

const makeReq = (forwardedFor) => ({
    method: 'GET',
    headers: { host: 'europe-west1-fb-hub.cloudfunctions.net', 'x-forwarded-for': forwardedFor }
});

describe('rate limit client address', () => {
    it('uses the address appended by the front end, not one written by the client', () => {
        expect(getClientAddress(makeReq('127.0.0.1, 203.0.113.7'))).toBe('203.0.113.7');
        expect(getClientAddress(makeReq('203.0.113.7'))).toBe('203.0.113.7');
    });

    it('does not let a spoofed loopback address skip the limit', () => {
        let res;
        for (let attempt = 0; attempt < 11; attempt += 1) {
            res = makeRes();
            enforceRateLimit(makeReq('127.0.0.1, 198.51.100.4'), res, 'health');
        }
        expect(res.statusCode).toBe(429);
    });

    it('does not let a rotating spoofed address reset the limit', () => {
        let res;
        for (let attempt = 0; attempt < 11; attempt += 1) {
            res = makeRes();
            enforceRateLimit(makeReq(`10.0.0.${attempt}, 198.51.100.9`), res, 'health');
        }
        expect(res.statusCode).toBe(429);
    });
});

describe('rate limit profiles', () => {
    it('does not let emoji reactions use up the limit of votes and predictions', () => {
        expect(resolveRateLimitProfile('share-reaction', 'POST')).toBe('reaction');
        expect(resolveRateLimitProfile('score-prediction', 'POST')).toBe('write');
    });
});
