import { describe, expect, it } from 'vitest';

process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'test-dummy', databaseURL: 'https://test-dummy.firebaseio.com' });
process.env.GCLOUD_PROJECT = 'test-dummy';

const { SEASONS_PATH, WINDOWS_PATH, refreshTransferWindows } = await import('./transferWindows.js');
const { COUNTRIES, parseFifaPage, parseTffAnnouncement, parseTffList } = await import('../utils/transferWindows.js');

const at = (date) => Date.parse(`${date}T03:00:00Z`);
const WINTER = ['2027-01-01', '2027-02-05'];
const item = (id, [opens, closes]) => ({ id, itemType: id.endsWith('season') ? 'season' : 'event', startDate: `${opens}T00:00:00`, endDate: `${closes}T00:00:00` });
const fifaPage = (own, others = WINTER) => {
    const groups = COUNTRIES.map((associationId) => ({
        associationId,
        data: [
            { type: 'Amateur', timelineItems: [item('1firstRegistration', ['2027-01-01', '2027-04-01'])] },
            {
                type: "Men's professional",
                timelineItems: [item('2season', ['2026-07-01', '2027-06-30']), ...(associationId === 'TUR' ? own : [others]).map((dates) => item('2secondRegistration', dates))]
            }
        ]
    }));
    return `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { blocks: [{ groups }] } })}</script></html>`;
};
const TITLE_2027 = '2027-2028 Sezonu Transfer ve Tescil D&ouml;nemleri Belirlendi';
const tffList = (title = '2026-2027 Sezonu Amatör Transfer ve Tescil Dönemleri Belirlendi') => `<a href='/default.aspx?pageID=687&ftxtID=60001'>\r\n  ${title}\r\n </a>`;
const ANNOUNCEMENT = '<p>2027-2028 futbol sezonunda 1. Transfer ve Tescil D&ouml;neminin 21&nbsp;Haziran 2027 tarihinde başlayıp, 3 Eyl&uuml;l 2027 tarihinde sona ermesine ve 2. Transfer ve Tescil Döneminin <b>3 Ocak 2028</b> tarihinde başlayıp 4 Şubat 2028 tarihinde sona ermesine karar verilmiştir.</p>';

/** Node cannot write windows-1254, which the TFF uses. */
const LETTERS = { ş: 0xfe, Ş: 0xde, ı: 0xfd, İ: 0xdd, ğ: 0xf0 };
const encodeTurkish = (text) => Uint8Array.from(text, (letter) => LETTERS[letter] ?? letter.charCodeAt(0));
const fetchOf = ({ fifa, list = tffList(), detail = ANNOUNCEMENT }) => async (url) => {
    const body = url.includes('fifa.com') ? fifa : url.includes('ftxtID') ? detail : list;
    if (body === null) return { ok: false, status: 403 };
    return { ok: true, arrayBuffer: async () => (url.includes('fifa.com') ? new TextEncoder().encode(body) : encodeTurkish(body)).buffer };
};
const createDatabase = (data = {}) => ({
    data,
    ref: (path) => ({
        once: async () => ({ val: () => data[path] ?? null }),
        set: async (value) => { data[path] = JSON.parse(JSON.stringify(value)); }
    })
});
const own = (database) => database.data[WINDOWS_PATH].countries.TUR;

describe('reading the pages', () => {
    it('takes professional windows only and the longer of two leagues', () => {
        const countries = parseFifaPage(fifaPage([['2027-01-06', '2027-02-08'], ['2027-01-13', '2027-02-09'], ['2027-07-01', '2027-07-02']]));
        expect(countries.ENG).toEqual([{ opens: '2027-01-01', closes: '2027-02-05' }]);
        expect(countries.TUR).toEqual([{ opens: '2027-01-13', closes: '2027-02-09' }]);
        expect(() => parseFifaPage('<html>Access denied</html>')).toThrow('no data');
    });

    it('reads the TFF announcement and leaves amateur ones out', () => {
        expect(parseTffList(tffList())).toEqual([]);
        expect(parseTffList(tffList(TITLE_2027))).toEqual([{ seasonStartYear: 2027, id: '60001' }]);
        expect(parseTffList(tffList('2023-2024 Futbol Sezonu Transfer ve Tescil Dönemleri Belirlendi'))).toHaveLength(1);
        expect(parseTffAnnouncement(ANNOUNCEMENT, 2027)).toEqual([{ opens: '2027-06-21', closes: '2027-09-03' }, { opens: '2028-01-03', closes: '2028-02-04' }]);
        expect(() => parseTffAnnouncement(ANNOUNCEMENT, 2026)).toThrow('could not be read');
    });
});

describe('refreshTransferWindows', () => {
    it('follows a longer window, and hides a season that the TFF has not announced', async () => {
        const database = createDatabase();
        const guess = ['2027-07-01', '2027-09-01'];
        await refreshTransferWindows({ database, now: at('2027-01-02'), fetchImpl: fetchOf({ fifa: fifaPage([WINTER, guess]) }) });
        expect(own(database)).toEqual([{ opens: '2027-01-01', closes: '2027-02-05' }]);
        await refreshTransferWindows({ database, now: at('2027-02-05'), fetchImpl: fetchOf({ fifa: fifaPage([['2027-01-01', '2027-02-15'], guess]) }) });
        expect(own(database)).toEqual([{ opens: '2027-01-01', closes: '2027-02-15' }]);
    });

    it('takes the TFF over rough FIFA dates until both agree', async () => {
        const database = createDatabase();
        const list = tffList(TITLE_2027);
        const refresh = (day, closes) => refreshTransferWindows({ database, now: at(day), fetchImpl: fetchOf({ list, fifa: fifaPage([['2027-07-01', closes]]) }) });
        await refresh('2027-06-02', '2027-09-01');
        expect(own(database)[0]).toEqual({ opens: '2027-06-21', closes: '2027-09-03' });
        await refresh('2027-06-10', '2027-09-03');
        await refresh('2027-08-20', '2027-09-10');
        expect(own(database)[0].closes).toBe('2027-09-10');
    });

    it('keeps the last good dates and reports a source that fails', async () => {
        const database = createDatabase();
        await refreshTransferWindows({ database, now: at('2027-01-02'), fetchImpl: fetchOf({ fifa: fifaPage([WINTER]) }) });
        const before = database.data[WINDOWS_PATH].countries;
        await expect(refreshTransferWindows({ database, now: at('2027-01-03'), fetchImpl: fetchOf({ fifa: null, list: null }) }))
            .rejects.toThrow(/tff.org responded 403|fifa.com responded 403/);
        expect(database.data[WINDOWS_PATH].countries).toEqual(before);
    });

    it('still saves FIFA’s dates when the TFF fails, and misses an announcement in July', async () => {
        const database = createDatabase();
        await expect(refreshTransferWindows({ database, now: at('2027-07-02'), fetchImpl: fetchOf({ fifa: fifaPage([], ['2027-07-01', '2027-08-31']) }) }))
            .rejects.toThrow('No TFF announcement for 2027');
        expect(database.data[WINDOWS_PATH].countries.ENG).toEqual([{ opens: '2027-07-01', closes: '2027-08-31' }]);
        expect(database.data[WINDOWS_PATH].countries.TUR).toBeUndefined();
        expect(Object.keys(database.data[SEASONS_PATH])).toEqual(['2026']);
    });
});
