/**
 * Pure checks behind the admin health alerts. Each check reads the records in
 * `ops/health` and says whether something needs the site owner's attention.
 */

const HOUR_MS = 60 * 60 * 1000;
// The daily refresh runs at 06:00 Istanbul time; allow two hours of slack.
const DAILY_REFRESH_MAX_AGE_MS = 26 * HOUR_MS;
const DAY_MS = 24 * HOUR_MS;
const QUOTA_WARNING_RATIO = 0.1;
const QUOTA_WARNING_MIN_REMAINING = 20;
const QUOTA_NEEDED_PER_DAY = 6;
// An alert that stays active is repeated once a day, not on every check.
const ALERT_REPEAT_MS = 24 * HOUR_MS;

// A part that fails once or twice usually comes back by itself the next morning.
const PART_ALERT_DAYS = 3;
const ISTANBUL_OFFSET_MS = 3 * HOUR_MS;

/**
 * The parts of the daily refresh that can fail while the rest goes on.
 * `isSeasonal` ones may find nothing at ESPN until the new season's first matches.
 * The fixtures and the squad are left to the SofaScore check.
 */
const REFRESH_PARTS = Object.freeze({
    playerArchive: { label: 'Oyuncu arşivi' },
    dataSnapshots: { label: 'Kayıtlı maç bilgileri', isSeasonal: true },
    uefaJourney: { label: 'Avrupa Yolculuğu' },
    countryPoints: { label: 'UEFA Puanı' },
    formerPlayers: { label: 'Eski Futbolcularımız' },
    opponentAnalysis: { label: 'Rakip Analizi' },
    streaks: { label: 'Seriler' },
    coaches: { label: 'Hocaların Karnesi' },
    opponentRecords: { label: 'Rakiplerimiz' },
    leagueKeepers: { label: 'Kaleciler', isSeasonal: true },
    europeanGoals: { label: 'Avrupa’daki Goller' },
    europeanTrips: { label: 'Avrupa Deplasmanları' },
    leagueMatches: { label: 'Lig istatistikleri' },
    cardTracking: { label: 'Kart takibi' },
    playerMatches: { label: 'Oyuncu maçları' },
    cupPlayerMatches: { label: 'Kupa maçları' },
    playerRoles: { label: 'Oyuncu mevkileri' },
    birthdays: { label: 'Doğum günleri' },
    transfers: { label: 'Transferler' },
    transferWindows: { label: 'Transfer kapanış günleri' },
    nationalMatches: { label: 'Milli maçlar' },
    images: { label: 'Fotoğraflar' },
    opponentPhotos: { label: 'Rakip fotoğrafları' },
    squadValues: { label: 'Kadro Değeri' },
    rankingPhotos: { label: 'Sıralama fotoğrafları' },
    leaguePhotos: { label: 'Süper Lig fotoğrafları' },
    motm: { label: 'Maçın Oyuncusu' },
    xiPredictions: { label: 'İlk 11 tahminleri' },
    rankPredictions: { label: 'Sezon sonu tahmini' },
    cleanup: { label: 'Eski kayıtları silme' }
});

const toNumber = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
};

/** Reads RapidAPI's request quota headers; null when the response has none. */
const readRapidApiQuota = (headers) => {
    const get = (name) => (typeof headers?.get === 'function' ? headers.get(name) : headers?.[name]);
    const limit = toNumber(get('x-ratelimit-requests-limit'));
    const remaining = toNumber(get('x-ratelimit-requests-remaining'));
    if (limit === null || remaining === null) return null;
    const resetSeconds = toNumber(get('x-ratelimit-requests-reset'));
    return { limit, remaining, resetSeconds };
};

const checkDailyRefresh = (record, now) => {
    if (!record || !toNumber(record.lastRunAt)) return { active: false };
    if (record.status === 'error') {
        return {
            active: true,
            title: 'Sabah güncellemesi yapılamadı',
            body: `Site dünkü bilgilerle çalışıyor. Hata kodu: ${record.errorCode || 'bilinmiyor'}`
        };
    }
    if (now - Number(record.lastRunAt) > DAILY_REFRESH_MAX_AGE_MS) {
        return {
            active: true,
            title: 'Sabah güncellemesi çalışmadı',
            body: 'Son güncelleme 26 saatten eski. Site eski bilgilerle çalışıyor.'
        };
    }
    return { active: false };
};

/**
 * Counts for how many mornings in a row each part has failed. A run that broke
 * off never reached the later parts, so it only adds failures.
 */
const countFailedParts = ({ stored, failedParts, isComplete, now }) => {
    const istanbul = new Date(now + ISTANBUL_OFFSET_MS);
    const today = istanbul.toISOString().slice(0, 10);
    const isSummerBreak = [6, 7].includes(istanbul.getUTCMonth());
    const counted = isComplete ? {} : { ...stored };
    for (const [key, error] of Object.entries(failedParts)) {
        if (isSummerBreak && REFRESH_PARTS[key]?.isSeasonal) continue;
        const previous = stored?.[key];
        const days = toNumber(previous?.days) || 0;
        counted[key] = {
            days: previous?.lastFailedOn === today ? days : days + 1,
            lastFailedOn: today,
            error: String(error?.message || error || '').slice(0, 200)
        };
    }
    return counted;
};

const checkRefreshParts = (parts) => {
    const broken = Object.entries(REFRESH_PARTS)
        .map(([key, { label }]) => ({ label, days: toNumber(parts?.[key]?.days) || 0 }))
        .filter(({ days }) => days >= PART_ALERT_DAYS);
    if (broken.length === 0) return { active: false };
    return {
        active: true,
        title: 'Sitede yenilenmeyen yer var',
        body: `Sabahları yenilenemeyenler: ${broken.map(({ label, days }) => `${label} (${days} gündür)`).join(', ')}.`
    };
};

const checkSofascore = (record) => {
    const lastFailureAt = toNumber(record?.lastFailureAt) || 0;
    const lastSuccessAt = toNumber(record?.lastSuccessAt) || 0;
    if (!lastFailureAt || lastFailureAt <= lastSuccessAt) return { active: false };
    const reason = record.lastStatus ? `HTTP ${record.lastStatus}` : (record.lastError || 'yanıt yok');
    return {
        active: true,
        title: 'SofaScore cevap vermiyor',
        body: `Fikstür ve kadro eski bilgilerle görünüyor. Hata: ${reason}`
    };
};

/** What the daily jobs still need: little is enough when the quota renews soon. */
const getQuotaThreshold = (quota, limit, now) => {
    const usual = Math.max(QUOTA_WARNING_MIN_REMAINING, Math.ceil(limit * QUOTA_WARNING_RATIO));
    const resetSeconds = toNumber(quota.resetSeconds);
    if (resetSeconds === null) return usual;
    const daysLeft = Math.max(0, Math.ceil(((toNumber(quota.updatedAt) ?? now) + resetSeconds * 1000 - now) / DAY_MS));
    return Math.min(usual, QUOTA_WARNING_MIN_REMAINING - 1 + daysLeft * QUOTA_NEEDED_PER_DAY);
};

const checkRapidApiQuota = (record, now) => {
    const limit = toNumber(record?.quota?.limit);
    const remaining = toNumber(record?.quota?.remaining);
    if (!limit || remaining === null) return { active: false };
    if (remaining > getQuotaThreshold(record.quota, limit, now)) return { active: false };
    return {
        active: true,
        title: 'SofaScore sorgu hakkı bitiyor',
        body: `${limit} haktan ${remaining} kaldı. Biterse fikstür güncellenmez.`
    };
};

const HEALTH_CHECKS = Object.freeze({
    dailyRefresh: {
        label: 'Sabah güncellemesi',
        recovered: 'Sabah güncellemesi yeniden çalışıyor.',
        run: (health, now) => checkDailyRefresh(health?.dailyDataRefresh, now)
    },
    refreshParts: {
        label: 'Yenilenmeyen yer',
        recovered: 'Artık her sabah hepsi yenileniyor.',
        run: (health) => checkRefreshParts(health?.refreshParts)
    },
    sofascore: {
        label: 'SofaScore',
        recovered: 'SofaScore yeniden cevap veriyor.',
        run: (health) => checkSofascore(health?.sofascore)
    },
    rapidApiQuota: {
        label: 'SofaScore sorgu hakkı',
        recovered: 'SofaScore sorgu hakkı yenilendi.',
        run: (health, now) => checkRapidApiQuota(health?.sofascore, now)
    }
});

/** Runs every check against `ops/health`. */
const evaluateHealth = (health, now = Date.now()) => Object.entries(HEALTH_CHECKS)
    .map(([key, check]) => ({ key, label: check.label, ...check.run(health || {}, now) }));

/**
 * Decides which pushes to send for one round of checks, given what was
 * already sent (`ops/healthAlerts/state`). An alert goes out when a problem
 * starts and again each day it lasts; a recovery note goes out once.
 */
const planHealthAlerts = (results, state = {}, now = Date.now()) => {
    const messages = [];
    const updates = {};
    for (const result of results) {
        const previous = state?.[result.key] || null;
        if (result.active) {
            const lastSentAt = toNumber(previous?.lastSentAt) || 0;
            const isNew = previous?.active !== true;
            if (isNew || now - lastSentAt >= ALERT_REPEAT_MS) {
                messages.push({ key: result.key, kind: 'alert', title: result.title, body: result.body });
                updates[result.key] = {
                    active: true,
                    since: isNew ? now : (toNumber(previous?.since) || now),
                    lastSentAt: now,
                    title: result.title,
                    body: result.body
                };
            }
        } else if (previous?.active === true) {
            messages.push({
                key: result.key,
                kind: 'recovered',
                title: `Düzeldi: ${HEALTH_CHECKS[result.key].label}`,
                body: HEALTH_CHECKS[result.key].recovered
            });
            updates[result.key] = null;
        }
    }
    return { messages, updates };
};

module.exports = {
    ALERT_REPEAT_MS,
    DAILY_REFRESH_MAX_AGE_MS,
    HEALTH_CHECKS,
    REFRESH_PARTS,
    countFailedParts,
    readRapidApiQuota,
    evaluateHealth,
    planHealthAlerts
};
