const { admin, db } = require('../config');
const { matchSquadPlayer } = require('../utils/cardTracking');
const { isQuietTime } = require('../utils/quietHours');
const { FENERBAHCE_ESPN_ID, findNextClub, findOwnSpell, findPreviousClub, readClubs, toClub, toTransferWindow } = require('../utils/transfers');
const { fetchAthleteJson, mapPlayers } = require('./formerPlayers');
const { addFeedItem } = require('./notificationFeed');
const { fetchEspnJson } = require('./opponentAnalysis');
const { PLAYER_ARCHIVE_ROOT } = require('./playerArchive');
const { PLAYER_ROLES_PATH } = require('./playerRoles');
const { findRecipients, sendToRecipients } = require('./pushDelivery');
const { APP_URL } = require('../constants/site');

/** What the site reads. */
const TRANSFERS_PATH = 'cache/transfers';
/** ESPN ids of everyone seen in the squad, and the moves fans have not heard about yet. */
const STATE_PATH = 'ops/transfers';
const TRANSFERS_URL = APP_URL;
const LEAGUE = 'tur.1';
const DAY_MS = 24 * 60 * 60 * 1000;
/** A player has to be missing from two morning lists: one incomplete answer is no transfer. */
const MISSING_FOR_MS = 1.5 * DAY_MS;
/** Someone back this soon was only missing from the list. */
const GLITCH_MS = 14 * DAY_MS;
/** ESPN often adds the other club some days later. */
const CLUB_LOOKUP_MS = 60 * DAY_MS;
const ANNOUNCE_WITHIN_MS = 4 * DAY_MS;
/** Someone who first counts as a first team player this long after joining came up from the academy. */
const SIGNING_FOUND_WITHIN_MS = 14 * DAY_MS;
const QUIET_FROM_HOUR = 22;
const MIN_SQUAD_SIZE = 15;
const ADULT_AGE = 21;
const MIN_YOUNG_VALUE = 500_000;

const toMove = (move) => Object.fromEntries(Object.entries(move).filter(([, value]) => value != null && value !== ''));

const loadRoster = async (season, fetchJson) => {
    const roster = await fetchJson(`${LEAGUE}/teams/${FENERBAHCE_ESPN_ID}/roster${season ? `?season=${season}` : ''}`);
    return (Array.isArray(roster?.athletes) ? roster.athletes : [])
        .filter((athlete) => athlete?.id && athlete.displayName)
        .map((athlete) => ({ id: String(athlete.id), name: String(athlete.displayName), age: Number(athlete.age) || null }));
};

/** Youth players come and go all year; only first team players are news. */
const isFirstTeam = ({ age, marketValue, role }) => Boolean(role) || age >= ADULT_AGE || Number(marketValue) >= MIN_YOUNG_VALUE;

const readClubsOf = async (espnId, fetchAthlete) => (
    espnId ? readClubs(await fetchAthlete(`${LEAGUE}/athletes/${espnId}/bio`)) : []
);

/** The summer before the first run, from ESPN's squads of both seasons. Moves without a known club are left out. */
const buildFirstSummer = async ({ roster, squad, roles, seasonStartYear, fetchJson, fetchAthlete }) => {
    const previous = await loadRoster(seasonStartYear - 1, fetchJson);
    if (roster.length === 0 || previous.length === 0) return null;
    const ids = (list) => new Set(list.map(({ id }) => id));
    const [currentIds, previousIds] = [ids(roster), ids(previous)];
    const season = { seasonStartYear, window: 'summer' };

    const arrivals = await mapPlayers(roster.filter(({ id }) => !previousIds.has(id)), async (athlete) => {
        const player = matchSquadPlayer(athlete.name, squad);
        if (!player || !isFirstTeam({ ...player, age: athlete.age, role: roles[player.id]?.role })) return null;
        const clubs = await readClubsOf(athlete.id, fetchAthlete);
        const club = findPreviousClub(clubs);
        const own = findOwnSpell(clubs);
        return club && own && toMove({
            kind: 'in', name: player.name, playerId: player.id, espnId: athlete.id, position: player.position, role: roles[player.id]?.role,
            ...toClub(club), isLoanReturn: own.start < seasonStartYear || null, ...season
        });
    });
    const departures = await mapPlayers(previous.filter(({ id }) => !currentIds.has(id)), async (athlete) => {
        const clubs = await readClubsOf(athlete.id, fetchAthlete);
        const club = findNextClub(clubs);
        // Still in the squad under a name ESPN's current list lacks.
        if (!club || !findOwnSpell(clubs) || matchSquadPlayer(athlete.name, squad)) return null;
        return toMove({ kind: 'out', name: athlete.name, espnId: athlete.id, ...toClub(club), ...season });
    });
    return [...arrivals, ...departures].filter(Boolean);
};

/**
 * Finds who joined and who left by comparing the morning's squad with everyone
 * seen in it before. The clubs come from ESPN. Spends no SofaScore request.
 * Runs after the player archive took in the same squad.
 */
const refreshTransfers = async ({
    squad,
    seasonStartYear,
    database = db,
    fetchJson = fetchEspnJson,
    fetchAthlete = fetchAthleteJson,
    now = Date.now()
}) => {
    if (!Array.isArray(squad) || squad.length < MIN_SQUAD_SIZE) return null;
    const read = async (path) => (await database.ref(path).once('value')).val() || {};
    const [archive, roles, cached, state] = await Promise.all([
        read(PLAYER_ARCHIVE_ROOT), read(PLAYER_ROLES_PATH), read(TRANSFERS_PATH), read(STATE_PATH)
    ]);
    const roster = await loadRoster(null, fetchJson).catch((error) => {
        console.warn('Squad could not be read from ESPN:', error?.message || error);
        return [];
    });
    const espnIds = { ...state.espnIds };
    const ages = {};
    for (const athlete of roster) {
        const player = matchSquadPlayer(athlete.name, squad);
        if (!player) continue;
        espnIds[player.id] = athlete.id;
        ages[player.id] = athlete.age;
    }

    const moves = { ...cached.moves };
    const pending = { ...state.pending };
    let isSeeded = state.seeded === true;
    if (!isSeeded) {
        const first = await buildFirstSummer({ roster, squad, roles, seasonStartYear, fetchJson, fetchAthlete });
        for (const move of first || []) moves[`${move.kind}-espn${move.espnId}`] = move;
        isSeeded = Boolean(first);
    }

    // Everyone in the very first archived squad was already here.
    const archived = Object.values(archive).filter((player) => player?.id != null);
    const startedAt = Math.min(...archived.map((player) => Number(player.firstSeenAt) || Infinity));
    const lastMoveOf = (id) => Object.entries(moves).filter(([, move]) => String(move.playerId) === String(id) && move.at)
        .sort(([, left], [, right]) => right.at - left.at)[0] || null;
    const squadIds = new Set(squad.map(({ id }) => String(id)));
    const add = (kind, player, at) => {
        const key = `${kind}-${player.id}-${toDayKey(at)}`;
        moves[key] = toMove({
            kind, name: String(player.name), playerId: player.id, espnId: espnIds[player.id], position: player.position,
            role: roles[player.id]?.role, at, ...toTransferWindow(at)
        });
        pending[key] = at;
    };

    for (const player of squad) {
        const [lastKey, last] = lastMoveOf(player.id) || [];
        if (last?.kind === 'out') {
            if (now - last.at < GLITCH_MS) {
                delete moves[lastKey];
                delete pending[lastKey];
            } else add('in', player, now);
            continue;
        }
        const firstSeenAt = Number(archive[player.id]?.firstSeenAt) || 0;
        if (last || firstSeenAt <= startedAt || now - firstSeenAt > SIGNING_FOUND_WITHIN_MS) continue;
        if (isFirstTeam({ ...player, age: ages[player.id], role: roles[player.id]?.role })) add('in', player, firstSeenAt);
    }
    for (const player of archived) {
        const lastSeenAt = Number(player.lastSeenAt) || 0;
        if (squadIds.has(String(player.id)) || now - lastSeenAt < MISSING_FOR_MS) continue;
        const last = lastMoveOf(player.id)?.[1];
        if (last?.kind === 'out') continue;
        // A player who never had a role and was no signing either is a youth player.
        if (roles[player.id]?.role || last) add('out', player, lastSeenAt);
    }

    const open = Object.entries(moves).filter(([, move]) => move.at && !move.clubId && move.espnId && now - move.at < CLUB_LOOKUP_MS)
        .map(([key, move]) => ({ id: move.espnId, key, move }));
    await mapPlayers(open, async ({ key, move }) => {
        const clubs = await readClubsOf(move.espnId, fetchAthlete);
        const own = findOwnSpell(clubs);
        const isLoanReturn = move.kind === 'in' && own && own.start < move.seasonStartYear ? true : null;
        moves[key] = toMove({ ...move, ...toClub(move.kind === 'in' ? findPreviousClub(clubs) : findNextClub(clubs)), isLoanReturn });
    });

    const kept = Object.fromEntries(Object.entries(moves).filter(([, move]) => move.seasonStartYear >= seasonStartYear - 1));
    await Promise.all([
        database.ref(TRANSFERS_PATH).set({ updatedAt: now, moves: kept }),
        database.ref(STATE_PATH).set({ seeded: isSeeded, espnIds, pending })
    ]);
    return Object.values(kept);
};

const toDayKey = (at) => new Date(at).toISOString().slice(0, 10);

const describeMove = ({ kind, name, clubName, isLoanReturn }) => {
    if (kind === 'out') return { title: `${name} ayrıldı`, body: clubName ? `Yeni kulübü: ${clubName}` : 'Artık kadromuzda değil.' };
    if (isLoanReturn) return { title: `${name} geri döndü`, body: clubName ? `Kiralık oynadığı kulüp: ${clubName}` : 'Yeniden kadromuzda.' };
    return { title: `${name} Fenerbahçe’de`, body: clubName ? `Geldiği kulüp: ${clubName}` : 'Kadromuza katıldı.' };
};

/** One push for everything that is new. */
const buildTransferPush = (moves) => {
    if (moves.length === 1) return describeMove(moves[0]);
    const names = (kind) => moves.filter((move) => move.kind === kind).map(({ name }) => name).join(', ');
    const [arrivals, departures] = [names('in'), names('out')];
    return {
        title: 'Kadroda değişiklik var',
        body: [arrivals && `Gelen: ${arrivals}`, departures && `Giden: ${departures}`].filter(Boolean).join(' · ')
    };
};

/** Tells fans about the moves the morning refresh found, once the night is over. */
const announceTransfers = async ({ database = db, messaging = admin.messaging(), now = Date.now() } = {}) => {
    if (isQuietTime(now, QUIET_FROM_HOUR)) return [];
    const pending = (await database.ref(`${STATE_PATH}/pending`).once('value')).val();
    if (!pending) return [];
    const stored = (await database.ref(`${TRANSFERS_PATH}/moves`).once('value')).val() || {};
    await database.ref(`${STATE_PATH}/pending`).set(null);
    const moves = Object.entries(pending)
        .filter(([key, at]) => stored[key] && now - Number(at) < ANNOUNCE_WITHIN_MS)
        .map(([key]) => stored[key]);
    if (moves.length === 0) return [];

    const push = buildTransferPush(moves);
    const feedId = `transfer-${now}`;
    await addFeedItem({ id: feedId, kind: 'transfer', ...push, url: TRANSFERS_URL }, { database, now });
    const recipients = findRecipients((await database.ref('notifications').once('value')).val(), 'transfers');
    if (recipients.length > 0) {
        const result = await sendToRecipients({
            recipients, data: { ...push, url: TRANSFERS_URL, type: 'transfer', feedId }, database, messaging, now
        });
        console.log(`🔁 Transfers: moves=${moves.length} sent=${result.sent} failed=${result.failed}`);
    }
    return moves;
};

module.exports = { STATE_PATH, TRANSFERS_PATH, announceTransfers, buildTransferPush, refreshTransfers };
