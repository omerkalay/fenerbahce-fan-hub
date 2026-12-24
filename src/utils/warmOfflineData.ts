import { fetchFenerbahceFixtures, fetchSquad } from '../services/api';
import { getSavedAt, isCompleteFixtureList, refreshSaved, type SavedResource } from './savedData';
import { getCurrentSeasonStartYear } from './seasons';

const FRESH_MS = 12 * 60 * 60_000;

const isOld = (resource: SavedResource) => Date.now() - (getSavedAt(resource) ?? 0) > FRESH_MS;

/**
 * On a first visit the pictures load before the service worker takes over. Asking
 * again puts them in its cache; the browser still has them, so it costs no data.
 */
const keepPictures = async () => {
    if (!navigator.serviceWorker?.controller) return;
    const sources = new Set(Array.from(document.images, (image) => image.currentSrc || image.src));
    await Promise.allSettled([...sources]
        .filter((source) => source.startsWith('https://'))
        .map((source) => fetch(source, { mode: 'cors', credentials: 'omit' })));
};

/** Saves the fixture list and squad for fans who have not opened those tabs lately. */
export const warmOfflineData = async () => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (!navigator.onLine || connection?.saveData) return;
    await keepPictures();
    if (isOld('squad')) await fetchSquad();
    if (isOld('fixtures')) {
        const season = getCurrentSeasonStartYear();
        await refreshSaved('fixtures', () => fetchFenerbahceFixtures(season), {
            season,
            isGood: isCompleteFixtureList,
        });
    }
};
