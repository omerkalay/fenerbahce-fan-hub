import { describe, expect, it, vi } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { announceTransfers, buildTransferPush, refreshTransfers } = await import('./transfers.js');
const { findNextClub, findPreviousClub, readClubs, toTransferWindow } = await import('../utils/transfers.js');

const DAY = 24 * 60 * 60 * 1000;
/** 06:00 in Istanbul. */
const MORNING = Date.UTC(2027, 0, 10, 3);
const team = (id, displayName, seasons) => ({ id, displayName, seasons });
const FB = (seasons) => team('436', 'Fenerbahce', seasons);

const createDatabase = (data) => ({
    data,
    ref: (path) => ({
        once: async () => ({ val: () => data[path] ?? (path.endsWith('/pending') ? data['ops/transfers']?.pending : path.endsWith('/moves') ? data['cache/transfers']?.moves : null) ?? null }),
        set: async (value) => {
            if (path === 'ops/transfers/pending') data['ops/transfers'].pending = value;
            else data[path] = JSON.parse(JSON.stringify(value));
        },
        transaction: async (update) => { data[path] = update(data[path] ?? null); }
    })
});

const regulars = Array.from({ length: 15 }, (_, index) => ({ id: index + 1, name: `Oyuncu${index} Soyad${index}`, position: 'D' }));
const archiveOf = (players, firstSeenAt, lastSeenAt) => Object.fromEntries(players.map((player) => [player.id, { ...player, firstSeenAt, lastSeenAt }]));
const START = MORNING - 20 * DAY;

/** One morning: the archive has already taken in the squad. */
const run = ({ squad, archive, roles = {}, roster = [], bios = {}, state = { seeded: true }, moves, now = MORNING }) => {
    const database = createDatabase({
        playerArchive: archive, 'cache/playerRoles': roles, 'ops/transfers': state, ...(moves && { 'cache/transfers': { moves } })
    });
    return refreshTransfers({
        squad, seasonStartYear: 2026, database, now,
        fetchJson: async (path) => ({ athletes: path.includes('season=2025') ? bios.previous || [] : roster }),
        fetchAthlete: async (path) => bios[path.split('/')[2]] || null
    }).then((list) => ({ list, data: database.data }));
};

describe('club history', () => {
    it('finds the club before and after, without national and youth teams', () => {
        const clubs = readClubs({ teamHistory: [
            team('18272', 'Kosovo', '2014-2017, 2023-2028'), FB('2019-2020, 2026-CURRENT'), team('84', 'Mallorca', '2021-2026'),
            team('112', 'Lazio', '2020-2022'), team('1', 'Türkiye U21', '2022-2027'), team('465', 'Türkiye', '2026-2028')
        ] });
        expect(clubs.map(({ name }) => name)).toEqual(['Fenerbahce', 'Mallorca', 'Lazio']);
        expect(findPreviousClub(clubs).name).toBe('Mallorca');
        expect(findNextClub(clubs)).toBeNull();
        expect(findNextClub(readClubs({ teamHistory: [FB('2025-2026'), team('371', 'West Ham United', '2023-CURRENT')] })).name).toBe('West Ham United');
    });

    it('names no club when two fit equally', () => {
        expect(findPreviousClub(readClubs({ teamHistory: [team('1', 'A', '2024-2025'), team('2', 'B', '2024-2025')] }))).toBeNull();
    });
});

it('puts late May into the next season and December into the winter window', () => {
    expect(toTransferWindow(Date.UTC(2027, 4, 20))).toEqual({ seasonStartYear: 2027, window: 'summer' });
    expect(toTransferWindow(Date.UTC(2026, 11, 28))).toEqual({ seasonStartYear: 2026, window: 'winter' });
    expect(toTransferWindow(Date.UTC(2027, 1, 1))).toEqual({ seasonStartYear: 2026, window: 'winter' });
});

describe('refreshTransfers', () => {
    const star = { id: 50, name: 'Yeni Yıldız', position: 'F' };
    const youth = { id: 51, name: 'Genç Oyuncu', position: 'M' };
    const base = archiveOf(regulars, START, MORNING);

    it('lists a signing with the club it came from, but no youth player', async () => {
        const { list, data } = await run({
            squad: [...regulars, star, youth],
            archive: { ...base, ...archiveOf([star, youth], MORNING, MORNING) },
            roster: [{ id: '900', displayName: 'Yeni Yildiz', age: 25 }, { id: '901', displayName: 'Genc Oyuncu', age: 17 }],
            bios: { 900: { teamHistory: [FB('2026-CURRENT'), team('176', 'Marseille', '2024-2026')] } }
        });
        expect(list).toEqual([{
            kind: 'in', name: 'Yeni Yıldız', playerId: 50, espnId: '900', position: 'F', at: MORNING,
            seasonStartYear: 2026, window: 'winter', clubId: '176', clubName: 'Marseille'
        }]);
        expect(Object.keys(data['ops/transfers'].pending)).toEqual(['in-50-2027-01-10']);
    });

    it('does not call a youth player a signing once he plays for the first team', async () => {
        const { list } = await run({
            squad: [...regulars, youth],
            archive: { ...base, ...archiveOf([youth], MORNING - 19 * DAY, MORNING) },
            roles: { 51: { role: 'CM' } }
        });
        expect(list).toEqual([]);
    });

    it('lists a departure only after two mornings and only for first team players', async () => {
        const gone = [{ id: 60, name: 'Giden Kaptan', position: 'M' }, { id: 61, name: 'Giden Genç', position: 'M' }];
        const roles = { 60: { role: 'CM' } };
        const at = (lastSeenAt) => run({ squad: regulars, archive: { ...base, ...archiveOf(gone, START, lastSeenAt) }, roles });
        expect((await at(MORNING - DAY)).list).toEqual([]);
        expect((await at(MORNING - 2 * DAY)).list).toMatchObject([{ kind: 'out', name: 'Giden Kaptan', role: 'CM', at: MORNING - 2 * DAY }]);
    });

    it('takes a departure back when the player was only missing from the list', async () => {
        const moves = { 'out-1-x': { kind: 'out', name: 'Oyuncu0 Soyad0', playerId: 1, at: MORNING - 3 * DAY, seasonStartYear: 2026, window: 'winter' } };
        const { list, data } = await run({ squad: regulars, archive: base, moves, state: { seeded: true, pending: { 'out-1-x': 1 } } });
        expect(list).toEqual([]);
        expect(data['ops/transfers'].pending).toEqual({});
    });

    it('adds the club later, once ESPN has it', async () => {
        const moves = { k: { kind: 'out', name: 'Giden', playerId: 70, espnId: '700', at: MORNING - 10 * DAY, seasonStartYear: 2026, window: 'winter' } };
        const { list } = await run({
            squad: regulars, archive: base, moves, bios: { 700: { teamHistory: [FB('2020-2026'), team('9', 'Sivasspor', '2026-CURRENT')] } }
        });
        expect(list).toMatchObject([{ name: 'Giden', clubName: 'Sivasspor' }]);
    });

    it('changes nothing after an incomplete squad answer', async () => {
        const { list, data } = await run({ squad: regulars.slice(0, 5), archive: base });
        expect(list).toBeNull();
        expect(data['cache/transfers']).toBeUndefined();
    });

    it('fills the first summer from the squads of both seasons without a push', async () => {
        const { list, data } = await run({
            squad: [...regulars, star], archive: { ...base, ...archiveOf([star], START, MORNING) }, state: null,
            roster: [{ id: '900', displayName: 'Yeni Yildiz', age: 25 }],
            bios: {
                previous: [{ id: '800', displayName: 'Eski Oyuncu', age: 30 }, { id: '801', displayName: 'Genc Takim', age: 17 }],
                900: { teamHistory: [FB('2020-CURRENT'), team('6870', 'Kasimpasa', '2025-2026')] },
                800: { teamHistory: [team('388', 'Coventry City', '2026-CURRENT'), FB('2025-2026')] },
                801: { teamHistory: [FB('2025-CURRENT')] }
            }
        });
        expect(list).toMatchObject([
            { kind: 'in', name: 'Yeni Yıldız', clubName: 'Kasimpasa', isLoanReturn: true, window: 'summer' },
            { kind: 'out', name: 'Eski Oyuncu', clubName: 'Coventry City', window: 'summer' }
        ]);
        expect(data['ops/transfers']).toMatchObject({ seeded: true, pending: {} });
    });
});

describe('announceTransfers', () => {
    it('waits for the morning and pushes once', async () => {
        const move = { kind: 'in', name: 'Yeni Yıldız', clubName: 'Marseille', at: MORNING };
        const database = createDatabase({
            'cache/transfers': { moves: { k: move, old: { ...move, name: 'Eski' } } },
            'ops/transfers': { seeded: true, pending: { k: MORNING, old: MORNING - 30 * DAY } },
            notifications: { on: { fcmToken: 'tok-on', generalNotifications: true }, off: { fcmToken: 'tok-off', defaultOptions: { oneHour: true, transfers: false } } }
        });
        const messaging = { sendEach: vi.fn(async (messages) => ({ responses: messages.map(() => ({ success: true })) })) };
        expect(await announceTransfers({ database, messaging, now: MORNING })).toEqual([]);
        await announceTransfers({ database, messaging, now: MORNING + DAY / 6 });
        await announceTransfers({ database, messaging, now: MORNING + DAY / 5 });
        expect(messaging.sendEach).toHaveBeenCalledTimes(1);
        expect(messaging.sendEach.mock.calls[0][0].map(({ token }) => token)).toEqual(['tok-on']);
        expect(Object.values(database.data['notificationFeed/items'])).toMatchObject([{ kind: 'transfer', title: 'Yeni Yıldız Fenerbahçe’de' }]);
    });

    it('joins several moves in one push', () => {
        expect(buildTransferPush([{ kind: 'in', name: 'A' }, { kind: 'out', name: 'B' }, { kind: 'out', name: 'C' }]))
            .toEqual({ title: 'Kadroda değişiklik var', body: 'Gelen: A · Giden: B, C' });
        expect(buildTransferPush([{ kind: 'out', name: 'B' }])).toEqual({ title: 'B ayrıldı', body: 'Artık kadromuzda değil.' });
    });
});
