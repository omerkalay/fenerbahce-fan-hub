import { describe, expect, it } from 'vitest';
import {
    MAX_DEVICES,
    buildGoneTokenUpdates,
    getDeviceKey,
    listAccountRecipients,
    listDeviceTokens,
    planDeviceRegistration
} from './deviceTokens.js';

const device = (token, updatedAt) => ({ [getDeviceKey(token)]: { token, updatedAt } });

describe('device tokens', () => {
    it('reads records saved before several devices were supported', () => {
        expect(listDeviceTokens({ fcmToken: 'phone' })).toEqual(['phone']);
        expect(listDeviceTokens(null)).toEqual([]);
        expect(listDeviceTokens({ fcmToken: ' bad ' })).toEqual([]);
    });

    it('lists the latest device first and each device once', () => {
        const record = { fcmToken: 'phone', devices: { ...device('laptop', 9), ...device('phone', 1), broken: { token: 5 } } };
        expect(listDeviceTokens(record)).toEqual(['phone', 'laptop']);
        expect(listAccountRecipients('u1', record)).toEqual([
            { userId: 'u1', token: 'phone', primary: true },
            { userId: 'u1', token: 'laptop', primary: false }
        ]);
    });

    it('keeps the older device when a second one registers', () => {
        const plan = planDeviceRegistration({ record: { fcmToken: 'phone' }, token: 'laptop', now: 50 });
        expect(plan.tokens).toEqual(['laptop', 'phone']);
        expect(Object.keys(plan.devices)).toEqual([getDeviceKey('laptop'), getDeviceKey('phone')]);
        expect(plan.dropped).toEqual([]);
    });

    it('replaces the previous token of the same device', () => {
        const record = { fcmToken: 'phone', devices: { ...device('phone', 2), ...device('laptop-old', 1) } };
        const plan = planDeviceRegistration({ record, token: 'laptop-new', replacedToken: 'laptop-old', now: 50 });
        expect(plan.tokens).toEqual(['laptop-new', 'phone']);
    });

    it('drops the device used longest ago above the limit', () => {
        const devices = Object.assign({}, ...Array.from({ length: MAX_DEVICES }, (_, index) => device(`t${index}`, index + 1)));
        const plan = planDeviceRegistration({ record: { devices }, token: 'new', now: 50 });
        expect(plan.tokens).toHaveLength(MAX_DEVICES);
        expect(plan.dropped).toEqual(['t0']);
    });

    it('clears fcmToken only when the gone device was the latest one', () => {
        const other = buildGoneTokenUpdates({ userId: 'u1', token: 'laptop', primary: false, code: 'x', now: 1 });
        expect(other).toEqual({ [`notifications/u1/devices/${getDeviceKey('laptop')}`]: null });
        expect(buildGoneTokenUpdates({ userId: 'u1', token: 'phone', primary: true, code: 'x', now: 1 }))
            .toMatchObject({ 'notifications/u1/fcmToken': null, 'notifications/u1/tokenInvalidAt': 1 });
    });
});
