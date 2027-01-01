const { db } = require('../config');
const { getEspnLeaguesForMatch } = require('../constants/espnCompetitions');
const { buildPredictionMeta } = require('./predictions');
const { nameEntries } = require('./fanNumbers');
const { countMatch } = require('./standings');
const { getMonthKeyForMs, getSeasonStartYearForMs } = require('../utils/scorePredictions');
const {
    XI_LOCK_BEFORE_KICKOFF_MS,
    XI_ROOT,
    XI_SIZE,
    applyXiScoreToStanding,
    identifyStarters,
    scoreXiPrediction
} = require('../utils/xiPredictions');

const XI_PICKS_ROOT = 'cache/xiPicks';
/** With fewer predictions the totals would give away somebody's eleven. */
const MIN_PUBLIC_PICKS = 5;
const SLOT_PATTERN = /^[A-Z]{1,3}\d?$/;
const SCORING_LOCK_TTL_MS = 5 * 60 * 1000;

const isFenerbahceName = (name) => /fenerbah/i.test(String(name || ''));

const buildXiPicksPath = (matchId, seasonStartYear) => `${XI_PICKS_ROOT}/${seasonStartYear}/${matchId}`;

const readSquad = async (database) => (
    Object.values((await database.ref('cache/squad').once('value')).val() || {}).filter(Boolean)
);

/**
 * Public totals of a match: how often each squad player was picked, and who
 * really starts once that is known. Entries stay private.
 */
const buildXiPicksUpdate = (matchId, match, starters = null) => {
    const seasonStartYear = match?.meta?.seasonStartYear ?? getSeasonStartYearForMs(match?.meta?.kickoffAt);
    const entries = Object.values(match?.entries || {});
    if (seasonStartYear == null || entries.length === 0) return {};
    const picks = {};
    for (const entry of entries) {
        for (const player of Object.values(entry?.players || {})) {
            if (player?.id != null) picks[player.id] = (picks[player.id] || 0) + 1;
        }
    }
    const path = buildXiPicksPath(matchId, seasonStartYear);
    return {
        [`${path}/predictions`]: entries.length,
        [`${path}/picks`]: entries.length >= MIN_PUBLIC_PICKS ? picks : null,
        ...(starters ? { [`${path}/starters`]: starters } : {})
    };
};

/** The starters as squad players. Somebody who left the squad is still known from the predictions. */
const identifyMatchStarters = (starters, squad, entries) => {
    const picked = Object.values(entries || {}).flatMap((entry) => Object.values(entry?.players || {}));
    const known = new Map([...picked, ...squad].map((player) => [String(player?.id), player]));
    return identifyStarters(starters.slice(0, XI_SIZE), [...known.values()]);
};

/** Publishes pick totals of scored matches whose entries are still stored. */
const syncXiPicks = async ({ database = db } = {}) => {
    const matches = (await database.ref(`${XI_ROOT}/matches`).once('value')).val() || {};
    const scored = Object.entries(matches)
        .filter(([, match]) => match?.result)
        .map(([matchId, match]) => buildXiPicksUpdate(matchId, match))
        .filter((update) => Object.keys(update).length > 0);
    if (scored.length > 0) await database.ref().update(Object.assign({}, ...scored));
    return scored.length;
};

/** Fenerbahçe's published starters for a match, if the lineup is out. */
const publishedFenerbahceStarters = (published) => {
    const lineups = published?.lineups;
    if (!lineups) return null;
    for (const side of ['home', 'away']) {
        const team = lineups[side];
        if (team && isFenerbahceName(team.teamName) && Array.isArray(team.starters) && team.starters.length >= XI_SIZE) {
            return team.starters;
        }
    }
    return null;
};

/**
 * Keeps the public totals in step with the published lineup, so fans see how
 * their eleven did before kickoff. Scoring writes the last word after the match.
 * Never throws: lineups and their push must not wait for this.
 */
const refreshXiPicks = async ({ matchId, database = db }) => {
    try {
        const match = (await database.ref(`${XI_ROOT}/matches/${matchId}`).once('value')).val();
        if (!match?.entries || match.result) return false;
        const seasonStartYear = match.meta?.seasonStartYear ?? getSeasonStartYearForMs(match.meta?.kickoffAt);
        if (seasonStartYear == null) return false;
        const [published, current] = (await Promise.all([
            `cache/matchLineups/${matchId}`,
            buildXiPicksPath(matchId, seasonStartYear)
        ].map((path) => database.ref(path).once('value')))).map((snapshot) => snapshot.val());
        const starters = publishedFenerbahceStarters(published);
        if (!starters) {
            if (current) await database.ref(buildXiPicksPath(matchId, seasonStartYear)).set(null);
            return Boolean(current);
        }
        const identified = identifyMatchStarters(starters, await readSquad(database), match.entries);
        const describe = (list) => Object.values(list || {}).map((starter) => `${starter?.id ?? ''}/${starter?.name}`).join();
        const isCurrent = current?.predictions === Object.keys(match.entries).length
            && describe(current.starters) === describe(identified);
        if (isCurrent) return false;
        await database.ref().update(buildXiPicksUpdate(matchId, match, identified));
        return true;
    } catch (error) {
        console.error('İlk 11 totals could not be updated:', error?.code || error?.message || error);
        return false;
    }
};

/** Lineup predictions close 75 minutes before kickoff, or when the lineup is out. */
const getXiLockAt = (kickoffAt) => kickoffAt - XI_LOCK_BEFORE_KICKOFF_MS;

/**
 * Saves or replaces a fan's starting XI prediction for the next match. The
 * eleven players must be distinct members of the current squad.
 */
const saveXiPrediction = async ({ uid, name, matchId, playerIds, formation, slots, database = db, now = Date.now() }) => {
    const ids = Array.isArray(playerIds) ? playerIds.map((id) => String(id)) : [];
    if (ids.length !== XI_SIZE || new Set(ids).size !== XI_SIZE) {
        return { status: 400, error: '11 farklı oyuncu seçmelisin.' };
    }

    const nextMatch = (await database.ref('cache/nextMatch').once('value')).val();
    if (!nextMatch || String(nextMatch.id) !== String(matchId)) {
        return { status: 404, error: 'Bu maç için ilk 11 tahmini açık değil.' };
    }
    // Cup matches have no lineup to score against.
    if (getEspnLeaguesForMatch(nextMatch).length === 0) {
        return { status: 409, error: 'Bu maç için ilk 11 tahmini yok.' };
    }
    const meta = buildPredictionMeta(nextMatch);
    if (!Number.isFinite(meta.kickoffAt) || now >= getXiLockAt(meta.kickoffAt)) {
        return { status: 409, error: 'İlk 11 tahminleri maçtan 75 dakika önce kilitlendi.' };
    }
    const published = (await database.ref(`cache/matchLineups/${meta.matchId}`).once('value')).val();
    if (publishedFenerbahceStarters(published)) {
        return { status: 409, error: 'İlk 11 açıklandı, tahminler kilitlendi.' };
    }

    const squad = (await database.ref('cache/squad').once('value')).val() || [];
    const byId = new Map((Array.isArray(squad) ? squad : Object.values(squad)).map((player) => [String(player?.id), player]));
    const players = ids.map((id) => byId.get(id));
    if (players.some((player) => !player)) {
        return { status: 400, error: 'Kadroda olmayan bir oyuncu seçtin.' };
    }

    // Where each player stands, only to draw the eleven again; points don't depend on it.
    const hasSlots = Array.isArray(slots) && slots.length === XI_SIZE && new Set(slots).size === XI_SIZE
        && slots.every((slot) => typeof slot === 'string' && SLOT_PATTERN.test(slot));
    const matchRef = database.ref(`${XI_ROOT}/matches/${meta.matchId}`);
    const entryRef = matchRef.child(`entries/${uid}`);
    const existing = (await entryRef.once('value')).val();
    const entry = {
        players: players.map((player, index) => ({
            id: player.id,
            name: String(player.name || ''),
            number: player.number ?? null,
            ...(hasSlots ? { slot: slots[index] } : {})
        })),
        formation: typeof formation === 'string' ? formation.slice(0, 16) : null,
        name,
        updatedAt: now
    };
    await entryRef.set(entry);
    await matchRef.child('meta').set({ ...meta, lockAt: getXiLockAt(meta.kickoffAt) });
    if (!existing) {
        await matchRef.child('count').transaction((current) => (Number(current) || 0) + 1);
    }
    return { status: 200, prediction: { playerIds: ids, formation: entry.formation, updatedAt: now } };
};

/** A missed result is looked for during seven days (missedResults.js), and the cleanup runs after it. */
const UNSCORED_KEEP_MS = 8 * 24 * 60 * 60 * 1000;

const acquireScoringLock = async (lockRef, now) => {
    const outcome = await lockRef.transaction((current) => {
        if (current?.status === 'done') return undefined;
        if (current?.status === 'running' && now - Number(current.startedAt || 0) < SCORING_LOCK_TTL_MS) return undefined;
        return { status: 'running', startedAt: now };
    });
    return Boolean(outcome?.committed);
};

/**
 * Scores every lineup prediction of a match against Fenerbahçe's actual
 * starters once, adding points to the season and monthly tables.
 */
const scoreXiPredictions = async ({ matchId, starters, database = db, now = Date.now() }) => {
    if (matchId == null || !Array.isArray(starters) || starters.length < XI_SIZE) return null;
    const matchRef = database.ref(`${XI_ROOT}/matches/${String(matchId)}`);
    const snapshot = (await matchRef.once('value')).val();
    if (!snapshot?.meta || snapshot.result) return null;

    const lockRef = matchRef.child('scoring');
    if (!(await acquireScoringLock(lockRef, now))) return null;

    try {
        const meta = snapshot.meta;
        const seasonStartYear = meta.seasonStartYear ?? getSeasonStartYearForMs(meta.kickoffAt);
        const monthKey = getMonthKeyForMs(meta.kickoffAt);
        const entries = await nameEntries(snapshot.entries, { database });
        const squad = await readSquad(database);
        const updates = {};
        let perfect = 0;
        let correctTotal = 0;

        for (const [uid, entry] of Object.entries(entries)) {
            const players = Array.isArray(entry?.players) ? entry.players : Object.values(entry?.players || {});
            const scored = scoreXiPrediction(players, starters, squad);
            correctTotal += scored.correct;
            if (scored.perfect) perfect += 1;
            updates[`${XI_ROOT}/matches/${matchId}/entries/${uid}/points`] = scored.points;
            updates[`${XI_ROOT}/matches/${matchId}/entries/${uid}/correct`] = scored.correct;
            updates[`predictions/xiHistory/${uid}/${matchId}`] = {
                correct: scored.correct,
                points: scored.points,
                opponentName: String(meta.opponentName || 'Rakip'),
                fenerbahceIsHome: meta.fenerbahceIsHome !== false,
                kickoffAt: Number(meta.kickoffAt) || null,
                seasonStartYear: seasonStartYear ?? null
            };
            const name = entry?.name;
            const tables = [
                ...(seasonStartYear != null ? [`xiLeaderboard/${seasonStartYear}`] : []),
                ...(monthKey ? [`xiMonthly/${monthKey}`] : [])
            ];
            for (const table of tables) {
                Object.assign(updates, await countMatch({
                    table, uid, matchId, applyScore: applyXiScoreToStanding, details: { name, scored, now }, database
                }));
            }
        }

        const count = Object.keys(entries).length;
        const result = {
            predictions: count,
            perfect,
            averageCorrect: count > 0 ? Math.round((correctTotal / count) * 10) / 10 : 0,
            starters: starters.map((starter) => String(starter?.name || '')).slice(0, XI_SIZE),
            seasonStartYear: seasonStartYear ?? null,
            scoredAt: now
        };
        updates[`${XI_ROOT}/matches/${matchId}/result`] = result;
        // A match scored late must not push a newer one off the screen.
        const latest = (await database.ref(`${XI_ROOT}/latest`).once('value')).val();
        const latestKickoff = latest && (await database.ref(`${XI_ROOT}/matches/${latest}/meta/kickoffAt`).once('value')).val();
        if (!(Number(latestKickoff) > Number(meta.kickoffAt))) updates[`${XI_ROOT}/latest`] = String(matchId);
        Object.assign(updates, buildXiPicksUpdate(
            matchId, snapshot, identifyMatchStarters(starters, squad, snapshot.entries)
        ));
        await database.ref().update(updates);
        await lockRef.set({ status: 'done', startedAt: now, finishedAt: Date.now() });
        return result;
    } catch (error) {
        await lockRef.set({ status: 'failed', startedAt: now, errorCode: error?.code || 'unknown' });
        throw error;
    }
};

/** Fenerbahçe's starters from the live payload's lineups. */
const fenerbahceStartersFromLineups = (lineups, fenerbahceSide) => {
    const team = fenerbahceSide ? lineups?.[fenerbahceSide] : null;
    const starters = team?.starters;
    return Array.isArray(starters) && starters.length >= XI_SIZE ? starters : null;
};

/** Drops per-match lineup prediction records other than the latest scored and upcoming ones. */
const cleanupXiPredictions = async ({ keepMatchIds = [], database = db, now = Date.now() } = {}) => {
    const root = (await database.ref(XI_ROOT).once('value')).val() || {};
    const keep = new Set([...keepMatchIds, root.latest].filter((id) => id != null).map(String));
    const deletes = {};
    for (const [matchId, entry] of Object.entries(root.matches || {})) {
        if (keep.has(matchId)) continue;
        if (entry?.result || Number(entry?.meta?.kickoffAt) < now - UNSCORED_KEEP_MS) {
            deletes[`${XI_ROOT}/matches/${matchId}`] = null;
            // A match without a result never counts in the season's totals.
            const seasonStartYear = entry?.meta?.seasonStartYear ?? getSeasonStartYearForMs(entry?.meta?.kickoffAt);
            if (!entry?.result && seasonStartYear != null) deletes[buildXiPicksPath(matchId, seasonStartYear)] = null;
        }
    }
    if (Object.keys(deletes).length > 0) await database.ref().update(deletes);
    return Object.keys(deletes).filter((path) => path.startsWith(XI_ROOT)).length;
};

module.exports = {
    cleanupXiPredictions,
    fenerbahceStartersFromLineups,
    getXiLockAt,
    publishedFenerbahceStarters,
    refreshXiPicks,
    saveXiPrediction,
    scoreXiPredictions,
    syncXiPicks
};
