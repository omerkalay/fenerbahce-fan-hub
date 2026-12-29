import { describe, expect, it } from 'vitest';
import { isNotificationOptionOn } from './notificationDefaults.js';
import { buildNotificationOptions } from '../handlers/notificationLogic.js';

const activeFan = { fcmToken: 't1', generalNotifications: true, defaultOptions: { oneHour: true } };

describe('notification defaults', () => {
    it('turns goal alerts and the prediction reminder on for an active fan who never chose', () => {
        expect(isNotificationOptionOn(activeFan, 'liveGoals')).toBe(true);
        expect(isNotificationOptionOn(activeFan, 'predictionReminder')).toBe(true);
        expect(isNotificationOptionOn(activeFan, 'liveMatchEvents')).toBe(false);
        expect(isNotificationOptionOn(activeFan, 'threeHours')).toBe(false);
    });

    it('never switches an option back on after the fan turned it off', () => {
        const fan = { ...activeFan, defaultOptions: { oneHour: true, liveGoals: false, predictionReminder: false } };
        expect(isNotificationOptionOn(fan, 'liveGoals')).toBe(false);
        expect(isNotificationOptionOn(fan, 'predictionReminder')).toBe(false);
    });

    it('keeps a fan who turned every notification off silent', () => {
        const fan = { fcmToken: 't2', generalNotifications: false, dailyCheck: false, defaultOptions: { oneHour: false } };
        expect(isNotificationOptionOn(fan, 'liveGoals')).toBe(false);
        expect(isNotificationOptionOn(fan, 'predictionReminder')).toBe(false);
        expect(isNotificationOptionOn(null, 'liveGoals')).toBe(false);
    });

    it('lets a newer option go with the one it belongs to until the fan chooses', () => {
        const fan = { ...activeFan, defaultOptions: { oneHour: true, liveGoals: false, predictionReminder: false } };
        expect(isNotificationOptionOn(activeFan, 'redCards')).toBe(true);
        expect(isNotificationOptionOn(fan, 'redCards')).toBe(false);
        expect(isNotificationOptionOn(fan, 'predictionResult')).toBe(false);
        expect(isNotificationOptionOn({ ...fan, defaultOptions: { liveGoals: false, redCards: true } }, 'redCards')).toBe(true);
        expect(isNotificationOptionOn(fan, 'rivalDrops')).toBe(true);
    });

    it('lets shares follow the general notifications until the fan chooses', () => {
        expect(isNotificationOptionOn(activeFan, 'shares')).toBe(true);
        expect(isNotificationOptionOn({ ...activeFan, generalNotifications: false }, 'shares')).toBe(false);
        expect(isNotificationOptionOn({ ...activeFan, defaultOptions: { shares: false } }, 'shares')).toBe(false);
        expect(isNotificationOptionOn({ generalNotifications: false, defaultOptions: { shares: true } }, 'shares')).toBe(true);
    });

    it('shows the effective value in the settings response', () => {
        expect(buildNotificationOptions(activeFan)).toMatchObject({ liveGoals: true, predictionReminder: true, liveMatchEvents: false });
        expect(buildNotificationOptions({ ...activeFan, defaultOptions: { liveGoals: false } }).liveGoals).toBe(false);
    });

    it('reads the morning check from its own place in the record', () => {
        expect(isNotificationOptionOn({ dailyCheck: true }, 'dailyCheck')).toBe(true);
        expect(isNotificationOptionOn({ dailyCheck: false, generalNotifications: true }, 'dailyCheck')).toBe(false);
    });
});
