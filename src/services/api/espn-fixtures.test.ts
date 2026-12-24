import { afterEach, describe, expect, it, vi } from 'vitest';
import { ESPN_FIXTURE_COMPETITIONS, fetchEspnFenerbahceFixtures } from './espn-fixtures';

const buildResponse = (payload: unknown): Response => ({
    ok: true,
    json: vi.fn().mockResolvedValue(payload)
} as unknown as Response);

describe('ESPN fixture competitions', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('requests the league, all three UEFA club competitions and friendlies', async () => {
        const championsLeagueQualifyingEvent = {
            id: 'ucl-1',
            date: '2026-08-18T19:00:00Z',
            season: { displayName: 'UEFA Champions League Qualifying' },
            competitions: [{
                id: 'ucl-1',
                date: '2026-08-18T19:00:00Z',
                competitors: [
                    {
                        homeAway: 'home',
                        team: { id: '436', displayName: 'Fenerbahce' },
                        score: { displayValue: '0', value: 0 }
                    },
                    {
                        homeAway: 'away',
                        team: { id: '167', displayName: 'Olympique Lyonnais' },
                        score: { displayValue: '0', value: 0 }
                    }
                ],
                status: { type: { state: 'pre', completed: false } }
            }]
        };

        const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
            const url = String(input);
            const isChampionsQualifyingFixtures = url.includes('/uefa.champions_qual/') && url.includes('fixture=true');
            return buildResponse({ events: isChampionsQualifyingFixtures ? [championsLeagueQualifyingEvent] : [] });
        });

        const result = await fetchEspnFenerbahceFixtures(2026);
        const requestedUrls = fetchMock.mock.calls.map(([input]) => String(input));

        expect(ESPN_FIXTURE_COMPETITIONS.map(({ slug }) => slug)).toEqual([
            'tur.1',
            'uefa.champions_qual',
            'uefa.champions',
            'uefa.europa_qual',
            'uefa.europa',
            'uefa.europa.conf_qual',
            'uefa.europa.conf',
            'club.friendly'
        ]);
        expect(requestedUrls).toHaveLength(18);
        expect(result.matches).toHaveLength(1);
        expect(result.matches[0]).toMatchObject({
            id: 'ucl-1',
            competitionKey: 'uefa.champions_qual',
            competitionGroup: 'europe',
            competitionLabel: 'UEFA Şampiyonlar Ligi Elemeleri'
        });
    });

    it('finds a winter friendly filed under the next calendar year and leaves out other seasons', async () => {
        const friendly = (id: string, date: string) => ({
            id,
            date,
            competitions: [{
                competitors: [
                    { homeAway: 'home', team: { id: '436', displayName: 'Fenerbahce' }, score: { displayValue: '2', value: 2 } },
                    { homeAway: 'away', team: { id: '9', displayName: 'LASK Linz' }, score: { displayValue: '1', value: 1 } }
                ],
                status: { type: { state: 'post', completed: true } }
            }]
        });
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
            const url = String(input);
            if (!url.includes('/club.friendly/') || url.includes('fixture=true')) return buildResponse({ events: [] });
            return buildResponse({ events: url.includes('season=2026')
                ? [friendly('winter', '2026-01-08T16:00Z')]
                : [friendly('summer', '2025-07-20T16:00Z'), friendly('last-winter', '2025-01-08T16:00Z')] });
        });

        const result = await fetchEspnFenerbahceFixtures(2025);
        expect(result.matches.map(({ id, competitionGroup, competitionLabel }) => [id, competitionGroup, competitionLabel])).toEqual([
            ['summer', 'friendly', 'Hazırlık Maçı'],
            ['winter', 'friendly', 'Hazırlık Maçı']
        ]);
    });
});
