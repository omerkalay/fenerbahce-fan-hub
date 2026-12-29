const { db, sleep } = require('../config');
const { ensureStoredImage } = require('./imageCache');
const { hasSpareQuota } = require('./opponentPlayers');
const { RANKING_PHOTOS_STATE_PATH } = require('./rankingPhotos');
const { getLatestQuota } = require('./sofascore');
const { SQUAD_VALUES_PATH } = require('./squadValues');
const { isDomesticCupMatch, isMatchCompleted } = require('../utils/cupFixtures');

const FENERBAHCE_ESPN_ID = '436';
const DAY_MS = 24 * 60 * 60 * 1000;
/** A player without a photo at SofaScore costs a request each time, so he is asked for rarely. */
const MISSING_RETRY_MS = 60 * DAY_MS;
/** So many failures in a row look like an outage; the run ends and the next day goes on. */
const MAX_FAILURES = 8;
const PHOTO_DELAY_MS = 250;
/** What does not fit in one run goes on the next day. */
const TIME_LIMIT_MS = 100_000;
/** Stricter than the other photo steps while the renewal is more than a few days away: their photos come first. */
const QUOTA_RESERVE = { fixed: 60, perDay: 10 };
/** The live score of a Turkish cup match takes up to about this many requests. */
const CUP_MATCH_REQUESTS = 80;

/** Turkish cup matches still to be played before the quota renews. */
const countCupMatches = (matches, quota, now) => {
    const renewsAt = (Number(quota?.updatedAt) || now) + Number(quota?.resetSeconds) * 1000;
    const upcoming = matches.filter((match) => {
        const kickoff = Number(match?.startTimestamp) * 1000;
        return isDomesticCupMatch(match) && !isMatchCompleted(match) && kickoff > now && kickoff < renewsAt;
    });
    return new Set(upcoming.map(({ id }) => String(id))).size;
};

/** SofaScore ids of the league's players: every club's most valuable ones first, then the rest club by club. */
const collectPlayerIds = ({ leagueTeamIds, clubs, teams }) => {
    const league = leagueTeamIds
        .filter((teamId) => teamId !== FENERBAHCE_ESPN_ID)
        .map((teamId) => ({
            total: Number(clubs?.[teamId]?.total) || 0,
            valued: Object.values(clubs?.[teamId]?.players || {}),
            squad: Object.values(teams?.[teamId]?.squad || {})
        }))
        .sort((left, right) => right.total - left.total);
    const ids = [...league.flatMap(({ valued }) => valued), ...league.flatMap(({ squad }) => squad)]
        .map(({ id }) => String(id));
    return [...new Set(ids)].filter((id) => /^\d+$/.test(id));
};

/**
 * Fills in the photos of all Süper Lig players from quota that nothing else
 * needs, a few each day. The squads come from the monthly squad values, so new
 * signings and promoted clubs join by themselves. Photos are kept by player,
 * also after a move to another club.
 */
const refreshLeaguePhotos = async ({
    matches = [],
    database = db,
    storePhoto = ensureStoredImage,
    readQuota = getLatestQuota,
    delayMs = PHOTO_DELAY_MS,
    now = Date.now()
}) => {
    const read = async (path) => (await database.ref(path).once('value')).val();
    const [leagueTeamIds, clubs, state] = await Promise.all([
        read(`${SQUAD_VALUES_PATH}/leagueTeamIds`),
        read(`${SQUAD_VALUES_PATH}/clubs`),
        read(RANKING_PHOTOS_STATE_PATH)
    ]);
    const ids = collectPlayerIds({ leagueTeamIds: Object.values(leagueTeamIds || {}).map(String), clubs, teams: state?.teams });
    if (ids.length === 0) return null;

    const stored = { ...state?.stored };
    const missing = Object.fromEntries(Object.entries(state?.missing || {})
        .filter(([id, askedAt]) => !stored[id] && now - Number(askedAt) < MISSING_RETRY_MS));
    const deadline = Date.now() + TIME_LIMIT_MS;
    const reserve = { ...QUOTA_RESERVE, fixed: QUOTA_RESERVE.fixed + CUP_MATCH_REQUESTS * countCupMatches(matches, readQuota(), now) };
    const canFetch = () => Date.now() < deadline && hasSpareQuota(readQuota(), now, reserve);

    let failures = 0;
    for (const id of ids) {
        if (stored[id] || missing[id]) continue;
        if (failures >= MAX_FAILURES || !canFetch()) break;
        try {
            if (await storePhoto('player', id, { canFetch, now })) {
                stored[id] = true;
                failures = 0;
            } else {
                missing[id] = now;
                failures += 1;
            }
        } catch (error) {
            failures += 1;
            console.warn(`League photo failed for ${id}:`, error?.message || error);
        }
        if (delayMs > 0) await sleep(delayMs);
    }
    await database.ref(RANKING_PHOTOS_STATE_PATH).update({ stored, missing });

    return {
        players: ids.length,
        stored: ids.filter((id) => stored[id]).length,
        missing: ids.filter((id) => missing[id]).length,
        quotaLeft: readQuota()?.remaining ?? null
    };
};

module.exports = { refreshLeaguePhotos };
