const { db } = require('../config');
const { isSameMatch } = require('../utils/matchIdentity');

const MATCH_REACTIONS_ROOT = 'matchReactions';
// Fans pick a key and the client owns the wording, so no free text is ever stored.
const MATCH_REACTION_KEYS = new Set([
    'goal', 'come-on', 'push', 'great-save', 'penalty', 'offside',
    'referee', 'change', 'missed', 'calm', 'hold', 'end-it',
    'emoji-love', 'emoji-clap', 'emoji-fire', 'emoji-laugh', 'emoji-shock', 'emoji-angry'
]);
const REACTION_COOLDOWN_MS = 10 * 1000;
const MAX_REACTIONS_PER_FAN = 100;
const MAX_MATCH_MS = 3 * 60 * 60 * 1000;
const POST_MATCH_MS = 15 * 60 * 1000;

const readValue = async (database, path) => (await database.ref(path).once('value')).val();

/** Reactions open at kickoff and close 15 minutes after the final whistle. */
const isReactionWindowOpen = ({ kickoffAt, finalizedAt = null, now }) => {
    if (!(kickoffAt > 0) || now < kickoffAt || now >= kickoffAt + MAX_MATCH_MS) return false;
    return !(finalizedAt > 0) || now < finalizedAt + POST_MATCH_MS;
};

const readFinalizedAt = async (database, nextMatch) => {
    const root = 'cache/lastFinishedMatch';
    const [startTimestamp, homeTeam, awayTeam, finalizedAt] = await Promise.all(
        ['startTimestamp', 'homeTeam', 'awayTeam', 'finalizedAt'].map((key) => readValue(database, `${root}/${key}`))
    );
    return isSameMatch({ startTimestamp, homeTeam, awayTeam }, nextMatch) ? Number(finalizedAt) : null;
};

/** Match minute shown next to a reaction, such as 68' or 90'+4'. */
const readMatchMinute = async (database) => {
    const [matchState, displayClock] = await Promise.all([
        readValue(database, 'cache/liveMatch/matchState'),
        readValue(database, 'cache/liveMatch/displayClock')
    ]);
    const clock = String(displayClock || '');
    return matchState === 'in' && /^\d{1,3}'?(?:\+\d{1,2})?'?$/.test(clock) ? clock : null;
};

/** Adds a preset reaction to the match's public stream. */
const addMatchReaction = async ({ uid, name, matchId, reaction, database = db, now = Date.now() }) => {
    if (!MATCH_REACTION_KEYS.has(reaction)) {
        return { status: 400, error: 'Geçersiz tepki.' };
    }

    const nextMatch = await readValue(database, 'cache/nextMatch');
    if (!nextMatch || String(nextMatch.id) !== String(matchId)) {
        return { status: 404, error: 'Bu maç için tepkiler açık değil.' };
    }
    const kickoffAt = Number(nextMatch.startTimestamp) * 1000;
    const finalizedAt = await readFinalizedAt(database, nextMatch);
    if (!isReactionWindowOpen({ kickoffAt, finalizedAt, now })) {
        return { status: 409, error: 'Tepkiler maç sırasında açık.' };
    }

    const matchRef = database.ref(`${MATCH_REACTIONS_ROOT}/${matchId}`);
    let refusal = null;
    const turn = await matchRef.child(`senders/${uid}`).transaction((current) => {
        refusal = null;
        const count = Number(current?.count) || 0;
        if (now - (Number(current?.lastAt) || 0) < REACTION_COOLDOWN_MS) {
            refusal = 'Biraz bekleyip tekrar dene.';
            return undefined;
        }
        if (count >= MAX_REACTIONS_PER_FAN) {
            refusal = 'Bu maç için tepki hakkın doldu.';
            return undefined;
        }
        return { count: count + 1, lastAt: now };
    });
    if (!turn.committed) {
        return { status: 429, error: refusal || 'Biraz bekleyip tekrar dene.' };
    }

    const minute = await readMatchMinute(database);
    await matchRef.child('items').push({ reaction, name, at: now, ...(minute ? { minute } : {}) });
    return { status: 200, cooldownMs: REACTION_COOLDOWN_MS };
};

/** Drops the reaction streams of every match other than the ones to keep. */
const cleanupMatchReactions = async ({ keepMatchIds = [], database = db } = {}) => {
    const keep = new Set(keepMatchIds.map(String));
    const stored = await readValue(database, MATCH_REACTIONS_ROOT) || {};
    const stale = Object.keys(stored).filter((matchId) => !keep.has(matchId));
    if (stale.length > 0) {
        await database.ref().update(Object.fromEntries(
            stale.map((matchId) => [`${MATCH_REACTIONS_ROOT}/${matchId}`, null])
        ));
    }
    return stale.length;
};

module.exports = {
    MATCH_REACTION_KEYS,
    REACTION_COOLDOWN_MS,
    addMatchReaction,
    cleanupMatchReactions,
    isReactionWindowOpen
};
