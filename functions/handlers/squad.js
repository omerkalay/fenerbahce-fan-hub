const { db } = require('../config');
const { buildApiBaseUrl } = require('./middleware');
const { PLAYER_ARCHIVE_ROOT, listFormerPlayers } = require('../services/playerArchive');

async function handleSquad(req, res) {
    const snapshot = await db.ref('cache/squad').once('value');
    const squad = snapshot.val() || [];
    const baseUrl = buildApiBaseUrl(req);
    const withPhoto = (player) => ({
        ...player,
        photo: `${baseUrl}/player-image/${player.id}`
    });

    const enrichedSquad = squad.map(withPhoto);
    if (req.query?.include !== 'former') {
        return res.json(enrichedSquad);
    }

    // Past lineups also need players who have left; their photos stay cached.
    const archive = (await db.ref(PLAYER_ARCHIVE_ROOT).once('value')).val() || {};
    const former = listFormerPlayers(archive, squad).map((player) => ({
        ...withPhoto({ id: player.id, name: player.name, position: player.position, number: player.number }),
        former: true
    }));
    return res.json([...enrichedSquad, ...former]);
}

module.exports = { handleSquad };
