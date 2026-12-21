const { db } = require('../config');

const PLAYER_ARCHIVE_ROOT = 'playerArchive';

const toArchiveRecord = (player, existing, now) => ({
    id: player.id,
    name: String(player.name || existing?.name || 'Unknown'),
    position: player.position ?? existing?.position ?? null,
    number: player.number ?? existing?.number ?? null,
    firstSeenAt: Number(existing?.firstSeenAt) || now,
    lastSeenAt: now
});

/**
 * Keeps every player who has been in the squad. The daily squad fetch is the
 * only source, so archiving costs no extra API request. Records are never
 * deleted, and their cached photos stay in imageCache, so lineups of past
 * matches can still show players who left the club.
 */
const archiveSquadPlayers = async ({ squad, database = db, now = Date.now() }) => {
    const players = (Array.isArray(squad) ? squad : []).filter((player) => player?.id != null);
    if (players.length === 0) return 0;
    const existing = (await database.ref(PLAYER_ARCHIVE_ROOT).once('value')).val() || {};
    const updates = {};
    for (const player of players) {
        const id = String(player.id);
        updates[`${PLAYER_ARCHIVE_ROOT}/${id}`] = toArchiveRecord(player, existing[id], now);
    }
    await database.ref().update(updates);
    return players.length;
};

/** Archived players who are no longer in the current squad. */
const listFormerPlayers = (archive, squad) => {
    const current = new Set((Array.isArray(squad) ? squad : []).map((player) => String(player?.id)));
    return Object.values(archive || {})
        .filter((player) => player?.id != null && !current.has(String(player.id)))
        .sort((left, right) => Number(right.lastSeenAt || 0) - Number(left.lastSeenAt || 0));
};

module.exports = { PLAYER_ARCHIVE_ROOT, archiveSquadPlayers, listFormerPlayers };
