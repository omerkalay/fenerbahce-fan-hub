const { isDomesticCupMatch, isMatchCompleted } = require('./cupFixtures');

const DAY_MS = 24 * 60 * 60 * 1000;
// The daily refresh, match ratings and our own pictures come first: this many
// requests a day stay untouched until the quota renews, on top of a fixed rest
// that also keeps the admin quota warning (50 of 500) from going off.
const QUOTA_RESERVE = { fixed: 60, perDay: 6 };
/** The live score of a Turkish cup match with extra time and a shootout takes up to this many requests. */
const CUP_MATCH_REQUESTS = 100;

const getRenewalTime = (quota, now) => (Number(quota?.updatedAt) || now) + Number(quota?.resetSeconds) * 1000;

/** Turkish cup matches still to be played before the quota renews. */
const countCupMatches = (matches, quota, now) => {
    const renewsAt = getRenewalTime(quota, now);
    const upcoming = (Array.isArray(matches) ? matches : []).filter((match) => {
        const kickoff = Number(match?.startTimestamp) * 1000;
        return isDomesticCupMatch(match) && !isMatchCompleted(match) && kickoff > now && kickoff < renewsAt;
    });
    return new Set(upcoming.map(({ id }) => String(id))).size;
};

/**
 * Whether one more request that can wait leaves enough quota for everything
 * else. `matches` lists the known fixtures; the live score of each cup match
 * among them stays paid for, whatever the caller's own reserve is.
 */
const hasSpareQuota = (quota, now = Date.now(), { fixed, perDay } = QUOTA_RESERVE, matches = []) => {
    const remaining = Number(quota?.remaining);
    const resetSeconds = Number(quota?.resetSeconds);
    // Without a clear answer from RapidAPI the request waits.
    if (quota?.remaining == null || quota?.resetSeconds == null) return false;
    if (!Number.isFinite(remaining) || !Number.isFinite(resetSeconds)) return false;
    const daysLeft = Math.max(0, Math.ceil((getRenewalTime(quota, now) - now) / DAY_MS));
    const cupMatches = countCupMatches(matches, quota, now);
    const cupReserve = cupMatches > 0
        ? QUOTA_RESERVE.fixed + daysLeft * QUOTA_RESERVE.perDay + cupMatches * CUP_MATCH_REQUESTS
        : 0;
    return remaining > Math.max(fixed + daysLeft * perDay, cupReserve);
};

/** Our own squad and the crests of the next matches need less room than other clubs' photos. */
const OWN_PHOTO_RESERVE = { fixed: 20, perDay: 6 };
const canFetchOwnPhoto = (quota, now, matches) => hasSpareQuota(quota, now, OWN_PHOTO_RESERVE, matches);

module.exports = { canFetchOwnPhoto, CUP_MATCH_REQUESTS, countCupMatches, hasSpareQuota };
