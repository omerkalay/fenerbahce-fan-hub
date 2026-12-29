import { get, ref } from 'firebase/database';
import { database } from '../../firebase';
import type { PastMeeting } from '../../types';
import { runSessionRequest } from './request-policy';

/** Our league and European results of the finished seasons, which the backend keeps. */
export const fetchPastResults = (): Promise<PastMeeting[]> => runSessionRequest('past-results', async () => {
    const seasons = (await get(ref(database, 'cache/fenerbahceResults'))).val() as Record<string, { matches?: PastMeeting[] }> | null;
    return Object.values(seasons ?? {}).flatMap(({ matches }) => Object.values(matches ?? {}));
}, false, (results) => results.length > 0);
