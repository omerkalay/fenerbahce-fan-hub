const { db } = require('../config');
const { buildApiBaseUrl } = require('./middleware');
const { PLAYER_ARCHIVE_ROOT, listFormerPlayers } = require('../services/playerArchive');
const { PLAYER_ROLES_PATH } = require('../services/playerRoles');

async function handleSquad(req, res) {
    const [snapshot, rolesSnapshot] = await Promise.all([
        db.ref('cache/squad').once('value'),
        db.ref(PLAYER_ROLES_PATH).once('value')
    ]);
    const squad = snapshot.val() || [];
    const roles = rolesSnapshot.val() || {};
    const baseUrl = buildApiBaseUrl(req);
    const withDetails = (player) => ({
        ...player,
        role: roles[player.id]?.role || null,
        photo: `${baseUrl}/player-image/${player.id}`
    });

    const enrichedSquad = squad.map(withDetails);
    if (req.query?.include !== 'former') {
        return res.json(enrichedSquad);
    }

    // Past lineups also need players who have left; their photos stay cached.
    const archive = (await db.ref(PLAYER_ARCHIVE_ROOT).once('value')).val() || {};
    const former = listFormerPlayers(archive, squad).map((player) => ({
        ...withDetails({ id: player.id, name: player.name, position: player.position, number: player.number }),
        former: true
    }));
    return res.json([...enrichedSquad, ...former]);
}

module.exports = { handleSquad };
