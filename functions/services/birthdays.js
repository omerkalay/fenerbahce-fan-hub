const { db } = require('../config');
const { matchSquadPlayer } = require('../utils/cardTracking');
const { fetchEspnJson } = require('./opponentAnalysis');

const BIRTHDAYS_PATH = 'cache/birthdays';
const FENERBAHCE_ROSTER = 'tur.1/teams/436/roster';

/** Caches the squad's dates of birth. ESPN has no date for some youth players. */
const refreshBirthdays = async ({ squad, database = db, fetchJson = fetchEspnJson }) => {
    const roster = await fetchJson(FENERBAHCE_ROSTER);
    const athletes = Array.isArray(roster?.athletes) ? roster.athletes : [];
    const birthdays = athletes.flatMap(({ displayName, dateOfBirth }) => {
        const date = String(dateOfBirth || '').match(/^\d{4}-\d{2}-\d{2}/)?.[0];
        const player = date && matchSquadPlayer(displayName, squad);
        return player ? [{ id: player.id, name: player.name, date }] : [];
    });
    // An empty answer keeps the last list.
    if (birthdays.length > 0) await database.ref(BIRTHDAYS_PATH).set(birthdays);
    return birthdays.length;
};

module.exports = { BIRTHDAYS_PATH, refreshBirthdays };
