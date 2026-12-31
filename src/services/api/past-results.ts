import { get, ref } from 'firebase/database';
import { database } from '../../firebase';
import type { PastMeeting } from '../../types';
import { runSessionRequest } from './request-policy';

/** Our league and European results of the finished seasons, which the backend keeps. */
export const fetchPastResults = (): Promise<PastMeeting[]> => runSessionRequest('past-results', async () => {
    const seasons = (await get(ref(database, 'cache/fenerbahceResults'))).val() as Record<string, { matches?: PastMeeting[] }> | null;
    return Object.values(seasons ?? {}).flatMap(({ matches }) => Object.values(matches ?? {}));
}, false, (results) => results.length > 0);

/** Every match against one club with its scorers, the newest first. */
export const fetchOpponentMatches = (opponentId: string): Promise<PastMeeting[]> => runSessionRequest(`opponent-matches-${opponentId}`, async () => {
    const matches = (await get(ref(database, `cache/opponentMatches/${opponentId}`))).val() as Record<string, PastMeeting> | null;
    return Object.values(matches ?? {}).sort((left, right) => Date.parse(right.date) - Date.parse(left.date));
}, false, (matches) => matches.length > 0);
