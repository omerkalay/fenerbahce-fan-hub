const { onRequest } = require("firebase-functions/v2/https");
const { rapidApiKey, rapidApiHost, adminRefreshKey, corsOptions } = require('../config');
const { enforceRateLimit, resolveRateLimitProfile } = require('./middleware');
const {
    handleNextMatch,
    handleNext3Matches,
    handleMatchStatus,
    handleCupFixtures,
    handleUefaJourney,
    handleLiveMatch,
    handleMatchSummary,
    handleStandings
} = require('./matches');
const { handleOpponentPlayers, handleSquad } = require('./squad');
const { handlePlayerImage, handleTeamImage } = require('./assets');
const { handlePollVote } = require('./polls');
const { handleMotmVote } = require('./motm');
const { handleFanName } = require('./fanName');
const { handleRankPrediction, handleScorePrediction, handleXiPrediction } = require('./predictions');
const { handleShareImage, handleShareReaction } = require('./shares');
const { handleFanPollVote } = require('./fanPolls');
const { handleMatchReaction } = require('./matchReactions');
const { handleHealth, handleRefresh } = require('./admin');
const { handleReminder, handleReminderDeviceRemoval, handleReminderPreferences } = require('./reminders');
const { handleAdminRoute } = require('./adminRouter');
const { version: APP_VERSION } = require('../package.json');
const { PRIMARY_REGION, US_ROLLBACK_REGION } = require('../regions');

// Upper bound per region, so a traffic spike cannot grow the bill without limit.
// One instance serves up to 80 requests at once, so this still allows 400 at the same moment.
const API_MAX_INSTANCES = 5;

// Main API - Express-style routing
const api = onRequest({
    ...corsOptions,
    maxInstances: API_MAX_INSTANCES,
    region: [US_ROLLBACK_REGION, PRIMARY_REGION],
    secrets: [rapidApiKey, rapidApiHost, adminRefreshKey]
}, async (req, res) => {
    const path = req.path.replace(/^\/+|\/+$/g, ''); // Remove leading/trailing slashes
    const segments = path.split('/');
    const endpoint = segments[0];
    const param = segments[1];
    const rateLimitProfile = resolveRateLimitProfile(endpoint, req.method);

    console.log(`[api] ${req.method} /${path}`);

    if (!enforceRateLimit(req, res, rateLimitProfile)) {
        return;
    }

    try {
        switch (endpoint) {
            case 'next-match':
            case 'nextMatch':
                return await handleNextMatch(req, res);

            case 'next-3-matches':
            case 'next3Matches':
                return await handleNext3Matches(req, res);

            case 'match-status':
            case 'matchStatus':
                return await handleMatchStatus(req, res);

            case 'cup-fixtures':
            case 'cupFixtures':
                return await handleCupFixtures(req, res);

            case 'uefa-journey':
            case 'uefaJourney':
                return await handleUefaJourney(req, res);

            case 'squad':
                return await handleSquad(req, res);

            case 'opponent-players':
                return await handleOpponentPlayers(req, res, param);

            case 'standings':
                return await handleStandings(req, res);

            case 'live-match':
            case 'liveMatch':
                return await handleLiveMatch(req, res);

            case 'match-summary':
            case 'matchSummary':
                return await handleMatchSummary(req, res, param);

            case 'player-image':
            case 'playerImage':
                return await handlePlayerImage(req, res, param);

            case 'team-image':
            case 'teamImage':
                return await handleTeamImage(req, res, param);

            case 'reminder':
                if (req.method === 'POST') {
                    return await handleReminder(req, res);
                }
                if (req.method === 'GET') {
                    return await handleReminderPreferences(req, res);
                }
                if (req.method === 'DELETE') {
                    return await handleReminderDeviceRemoval(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'poll-vote':
            case 'pollVote':
                if (req.method === 'POST') {
                    return await handlePollVote(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'motm-vote':
                if (req.method === 'POST') {
                    return await handleMotmVote(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'score-prediction':
                if (req.method === 'POST') {
                    return await handleScorePrediction(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'xi-prediction':
                if (req.method === 'POST') {
                    return await handleXiPrediction(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'rank-prediction':
                if (req.method === 'POST') {
                    return await handleRankPrediction(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'fan-name':
                if (req.method === 'GET') {
                    return await handleFanName(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'share-image':
                return await handleShareImage(req, res, param);

            case 'share-reaction':
                if (req.method === 'POST') {
                    return await handleShareReaction(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'fan-poll-vote':
                if (req.method === 'POST') {
                    return await handleFanPollVote(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'match-reaction':
                if (req.method === 'POST') {
                    return await handleMatchReaction(req, res);
                }
                return res.status(405).json({ error: 'Method not allowed' });

            case 'health':
                return await handleHealth(req, res);

            case 'refresh':
                return await handleRefresh(req, res);

            case 'admin':
                return await handleAdminRoute(req, res, segments.slice(1));

            default:
                return res.json({
                    message: 'Fenerbahce Fan Hub API (Firebase)',
                    version: APP_VERSION,
                    endpoints: [
                        '/next-match',
                        '/next-3-matches',
                        '/match-status',
                        '/cup-fixtures?seasonStartYear=YYYY',
                        '/uefa-journey?seasonStartYear=YYYY',
                        '/squad?include=former',
                        '/opponent-players/:espnTeamId',
                        '/standings',
                        '/live-match',
                        '/match-summary/:matchId',
                        '/player-image/:id',
                        '/team-image/:id',
                        '/reminder (GET, POST, DELETE)',
                        '/poll-vote (POST)',
                        '/motm-vote (POST)',
                        '/score-prediction (POST)',
                        '/xi-prediction (POST)',
                        '/rank-prediction (POST)',
                        '/fan-name',
                        '/share-image/:id',
                        '/share-reaction (POST)',
                        '/fan-poll-vote (POST)',
                        '/match-reaction (POST)',
                        '/health',
                        '/refresh',
                        '/admin/*'
                    ]
                });
        }
    } catch (error) {
        console.error('API Error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = { api, handleReminder, handleReminderPreferences };
