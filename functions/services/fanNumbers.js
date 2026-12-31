const { randomInt } = require('node:crypto');
const { db } = require('../config');
const { isUnnamed, toNumberedName, toPublicName } = require('../utils/fanName');

/** Account id to number. Closed to everyone by the database rules; only the server reads it. */
const FAN_NUMBERS_ROOT = 'fanNumbers';
const FIRST_NUMBER = 1000;
const LAST_NUMBER = 9999;

const pickFreeNumber = (taken, random) => {
    // Never more than half full, so a free number is always found fast.
    let last = LAST_NUMBER;
    while (taken.size * 2 >= last - FIRST_NUMBER + 1) last = last * 10 + 9;
    let number;
    do number = random(FIRST_NUMBER, last + 1); while (taken.has(number));
    return number;
};

/**
 * The names of accounts without one, such as "Taraftar 4821", by account id.
 * A fan keeps the first number for good. All numbers are given out in one
 * transaction over the whole list, so two fans cannot get the same one even
 * when they arrive together. The number is random: it tells neither how many
 * such fans there are nor which account it belongs to.
 */
const numberFans = async (uids, { database = db, random = randomInt } = {}) => {
    const wanted = [...new Set(uids)];
    if (wanted.length === 0) return {};
    const ref = database.ref(FAN_NUMBERS_ROOT);
    let numbers = (await ref.once('value')).val() || {};
    if (wanted.some((uid) => !numbers[uid])) {
        const { committed, snapshot } = await ref.transaction((current) => {
            const next = { ...(current || {}) };
            const taken = new Set(Object.values(next));
            for (const uid of wanted) {
                if (next[uid]) continue;
                next[uid] = pickFreeNumber(taken, random);
                taken.add(next[uid]);
            }
            return next;
        });
        if (!committed) throw new Error('Fan numbers could not be saved');
        numbers = snapshot.val();
    }
    return Object.fromEntries(wanted.map((uid) => [uid, toNumberedName(numbers[uid])]));
};

/** The name of a signed-in fan for the public tables. */
const getPublicName = async (user, options) => (
    isUnnamed(user.name) ? (await numberFans([user.uid], options))[user.uid] : toPublicName(user.name)
);

/** Full names of accounts by id, for the admin only. */
const getFanNames = async (users, options) => {
    const numbered = await numberFans(users.filter((user) => isUnnamed(user.displayName)).map(({ uid }) => uid), options);
    return Object.fromEntries(users.map(({ uid, displayName }) => [uid, numbered[uid] || String(displayName).trim()]));
};

/** Saved predictions by account id, with a number where one was saved without a name. */
const nameEntries = async (entries, options) => {
    const saved = entries && typeof entries === 'object' ? entries : {};
    const numbered = await numberFans(Object.keys(saved).filter((uid) => isUnnamed(saved[uid]?.name)), options);
    return Object.fromEntries(Object.entries(saved).map(([uid, entry]) => (
        [uid, numbered[uid] ? { ...entry, name: numbered[uid] } : entry]
    )));
};

module.exports = { FAN_NUMBERS_ROOT, getFanNames, getPublicName, nameEntries, numberFans };
