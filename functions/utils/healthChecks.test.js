import { describe, expect, it } from 'vitest';
import {
    ALERT_REPEAT_MS,
    DAILY_REFRESH_MAX_AGE_MS,
    evaluateHealth,
    planHealthAlerts,
    readRapidApiQuota
} from './healthChecks.js';

const NOW = Date.UTC(2026, 11, 21, 9, 0);
const byKey = (results) => Object.fromEntries(results.map((result) => [result.key, result]));

describe('readRapidApiQuota', () => {
    it('reads the RapidAPI quota headers', () => {
        const headers = new Headers({
            'x-ratelimit-requests-limit': '500',
            'x-ratelimit-requests-remaining': '42',
            'x-ratelimit-requests-reset': '86400'
        });
        expect(readRapidApiQuota(headers)).toEqual({ limit: 500, remaining: 42, resetSeconds: 86400 });
    });

    it('returns null without quota headers', () => {
        expect(readRapidApiQuota(new Headers())).toBeNull();
    });
});

describe('evaluateHealth', () => {
    it('stays quiet when everything works', () => {
        const results = byKey(evaluateHealth({
            dailyDataRefresh: { lastRunAt: NOW - 3 * 60 * 60 * 1000, status: 'ok' },
            sofascore: { lastSuccessAt: NOW - 1000, lastFailureAt: NOW - 5000, quota: { limit: 500, remaining: 300 } }
        }, NOW));
        expect(Object.values(results).every((result) => !result.active)).toBe(true);
    });

    it('flags a failed or missed daily refresh', () => {
        expect(byKey(evaluateHealth({ dailyDataRefresh: { lastRunAt: NOW - 1000, status: 'error', errorCode: 'x' } }, NOW)).dailyRefresh.active).toBe(true);
        expect(byKey(evaluateHealth({ dailyDataRefresh: { lastRunAt: NOW - DAILY_REFRESH_MAX_AGE_MS - 1, status: 'ok' } }, NOW)).dailyRefresh.active).toBe(true);
        expect(byKey(evaluateHealth({}, NOW)).dailyRefresh.active).toBe(false);
    });

    it('flags SofaScore when the latest call failed', () => {
        const result = byKey(evaluateHealth({ sofascore: { lastSuccessAt: NOW - 5000, lastFailureAt: NOW - 1000, lastStatus: 404 } }, NOW)).sofascore;
        expect(result.active).toBe(true);
        expect(result.body).toContain('HTTP 404');
    });

    it('accepts a small rest when the quota renews soon', () => {
        const check = (remaining, days) => byKey(evaluateHealth({
            sofascore: { quota: { limit: 500, remaining, resetSeconds: days * 86400, updatedAt: NOW } }
        }, NOW)).rapidApiQuota.active;
        expect(check(32, 2)).toBe(false);
        expect(check(31, 2)).toBe(true);
        expect(check(50, 20)).toBe(true);
        expect(check(20, 0)).toBe(false);
    });

    it('flags a nearly used up RapidAPI quota', () => {
        const check = (remaining) => byKey(evaluateHealth({ sofascore: { quota: { limit: 500, remaining } } }, NOW)).rapidApiQuota.active;
        expect(check(51)).toBe(false);
        expect(check(50)).toBe(true);
        expect(check(0)).toBe(true);
    });
});

describe('planHealthAlerts', () => {
    const active = { key: 'sofascore', active: true, title: 'down', body: 'x' };

    it('sends a new alert once and repeats it daily', () => {
        const first = planHealthAlerts([active], {}, NOW);
        expect(first.messages).toHaveLength(1);
        const state = { sofascore: first.updates.sofascore };
        expect(planHealthAlerts([active], state, NOW + 60_000).messages).toHaveLength(0);
        const repeat = planHealthAlerts([active], state, NOW + ALERT_REPEAT_MS);
        expect(repeat.messages).toHaveLength(1);
        expect(repeat.updates.sofascore.since).toBe(NOW);
    });

    it('sends one recovery note and clears the state', () => {
        const plan = planHealthAlerts([{ key: 'sofascore', active: false }], { sofascore: { active: true, lastSentAt: NOW } }, NOW);
        expect(plan.messages[0]).toMatchObject({ kind: 'recovered' });
        expect(plan.updates).toEqual({ sofascore: null });
        expect(planHealthAlerts([{ key: 'sofascore', active: false }], {}, NOW).messages).toHaveLength(0);
    });
});
