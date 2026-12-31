/**
 * The admin's view of registered fans: who they are, which notifications they
 * have on, and what they answered. Only the admin router may use it; the
 * database rules keep every one of these records closed to other fans.
 */
const { listDeviceTokens } = require('../utils/deviceTokens');
const { isUnnamed } = require('../utils/fanName');
const { getFanNames } = require('./fanNumbers');
const { isNotificationOptionOn } = require('../utils/notificationDefaults');
const { getSeasonStartYearForMs } = require('../utils/manOfTheMatch');
const { RANK_ROOT, RANK_ROUNDS, getRankRoundWindow } = require('../utils/rankPredictions');

const USER_PAGE_SIZE = 1000;
/** Far above today's size; past it the list says that it is cut. */
const MAX_USER_PAGES = 2;
const MAX_HISTORY = 10;
const ROUND_LABELS = { summer: 'Eylül tahmini', winter: 'Şubat tahmini' };

const isRecord = (value) => Boolean(value) && typeof value === 'object';
const entriesOf = (value) => Object.entries(isRecord(value) ? value : {});
const listOf = (value) => Object.values(isRecord(value) ? value : {}).filter(Boolean);
const toTime = (value) => Date.parse(String(value || '')) || 0;

const listFans = async (database, authService, records, optionKeys, history) => {
    const fans = [];
    let pageToken;
    for (let page = 0; page < MAX_USER_PAGES; page += 1) {
        const result = await authService.listUsers(USER_PAGE_SIZE, pageToken);
        const users = result.users.filter((user) => !user.disabled);
        const names = await getFanNames(users, { database });
        for (const user of users) {
            const record = records?.[user.uid];
            fans.push({
                id: user.uid,
                name: names[user.uid],
                unnamed: isUnnamed(user.displayName),
                photoURL: user.photoURL || null,
                joinedAt: toTime(user.metadata?.creationTime) || null,
                lastSeenAt: Math.max(toTime(user.metadata?.lastRefreshTime), toTime(user.metadata?.lastSignInTime)) || null,
                hasDevice: listDeviceTokens(record).length > 0,
                notifications: [
                    ...(record?.generalNotifications === true ? ['generalNotifications'] : []),
                    ...optionKeys.filter((key) => isNotificationOptionOn(record, key))
                ],
                history: history(user.uid)
            });
        }
        pageToken = result.pageToken;
        if (!pageToken) break;
    }
    fans.sort((left, right) => (right.lastSeenAt || 0) - (left.lastSeenAt || 0));
    return { fans, truncated: Boolean(pageToken) };
};

const matchTitle = ({ opponentName, fenerbahceIsHome }) => (
    fenerbahceIsHome === false ? `${opponentName || 'Rakip'} - Fenerbahçe` : `Fenerbahçe - ${opponentName || 'Rakip'}`
);

/** Home side's goals first, like the match title. */
const scoreText = (fenerbahce, opponent, fenerbahceIsHome) => (
    fenerbahceIsHome === false ? `${opponent}-${fenerbahce}` : `${fenerbahce}-${opponent}`
);

/** Collects people under the answer they gave; the most given answer comes first. */
const groupAnswers = (answers) => {
    const groups = new Map();
    for (const { label, ...person } of answers) {
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(person);
    }
    return [...groups].map(([label, people]) => ({ label, people }))
        .sort((left, right) => right.people.length - left.people.length || left.label.localeCompare(right.label, 'tr'));
};

const groupByOption = (options, users) => options.map(({ key, label }) => ({
    label,
    people: entriesOf(users).filter(([, vote]) => vote === key).map(([id]) => ({ id }))
}));

const buildFanPollQuestions = (polls) => listOf(polls?.items)
    .sort((left, right) => Number(right.createdAt) - Number(left.createdAt))
    .map((poll) => ({
        id: `poll-${poll.id}`,
        kind: 'poll',
        title: String(poll.question || ''),
        matchId: null,
        match: null,
        closesAt: Number(poll.closesAt) || null,
        groups: groupByOption(listOf(poll.options), polls.ballots?.[poll.id]?.users)
    }));

/** Everything asked about one match, in the order the site asks it. */
const buildMatchQuestions = (matchId, meta, { polls, scores, xi, motm }) => {
    const match = matchTitle(meta);
    const base = { matchId, match, closesAt: null };
    // A "home" vote always means Fenerbahçe, wherever the match is played (src/components/Poll.tsx).
    const winnerOptions = [
        { key: 'home', label: 'Fenerbahçe' },
        { key: 'draw', label: 'Beraberlik' },
        { key: 'away', label: meta.opponentName || 'Rakip' }
    ];
    if (meta.fenerbahceIsHome === false) winnerOptions.reverse();
    const candidates = listOf(motm?.matches?.[matchId]?.ballot?.candidates);
    return [
        {
            ...base,
            id: `winner-${matchId}`,
            kind: 'winner',
            title: 'Maçı kim kazanır?',
            groups: groupByOption(winnerOptions, polls?.[matchId]?.users)
        },
        {
            ...base,
            id: `score-${matchId}`,
            kind: 'score',
            title: 'Skor tahmini',
            groups: groupAnswers(entriesOf(scores?.[matchId]?.entries).map(([id, entry]) => ({
                id,
                label: scoreText(entry.fenerbahce, entry.opponent, meta.fenerbahceIsHome),
                ...(Number.isFinite(entry.points) ? { note: `${entry.points} puan` } : {})
            })))
        },
        {
            ...base,
            id: `xi-${matchId}`,
            kind: 'xi',
            title: 'İlk 11 tahmini',
            groups: entriesOf(xi?.[matchId]?.entries).map(([id, entry]) => ({
                label: listOf(entry.players).map((player) => player.name).join(', '),
                people: [{ id, ...(Number.isFinite(entry.correct) ? { note: `${entry.correct} doğru` } : {}) }]
            }))
        },
        {
            ...base,
            id: `motm-${matchId}`,
            kind: 'motm',
            title: 'Maçın Oyuncusu',
            groups: groupAnswers(entriesOf(motm?.matches?.[matchId]?.ballotState?.users).map(([id, key]) => ({
                id,
                label: String(candidates.find((candidate) => candidate.key === key)?.name || 'Bilinmeyen oyuncu')
            })))
        }
    ];
};

const buildRankQuestions = (seasonStartYear, season) => RANK_ROUNDS.map((round) => ({
    id: `rank-${seasonStartYear}-${round.id}`,
    kind: 'rank',
    title: 'Bu sezon kaçıncı oluruz?',
    matchId: null,
    match: ROUND_LABELS[round.id],
    closesAt: getRankRoundWindow(seasonStartYear, round).closesAt,
    groups: groupAnswers(entriesOf(season?.rounds?.[round.id]?.entries).map(([id, entry]) => ({ id, label: `${entry.rank}. sıra` })))
}));

/** Matches that still have their answers stored, newest first. */
const collectMatches = ({ nextMatch, scores, xi, motm }) => {
    const matches = new Map();
    const add = (matchId, meta) => {
        if (meta && !matches.has(String(matchId))) matches.set(String(matchId), meta);
    };
    if (nextMatch?.id != null) {
        const fenerbahceIsHome = Number(nextMatch.homeTeam?.id) === 3052;
        add(nextMatch.id, {
            fenerbahceIsHome,
            opponentName: (fenerbahceIsHome ? nextMatch.awayTeam : nextMatch.homeTeam)?.name,
            kickoffAt: Number(nextMatch.startTimestamp) * 1000
        });
    }
    entriesOf(scores).forEach(([matchId, entry]) => add(matchId, entry?.meta));
    entriesOf(xi).forEach(([matchId, entry]) => add(matchId, entry?.meta));
    entriesOf(motm?.matches).forEach(([matchId, entry]) => add(matchId, entry?.ballot));
    return [...matches].sort(([, left], [, right]) => (Number(right.kickoffAt) || 0) - (Number(left.kickoffAt) || 0));
};

/** A fan's finished predictions, newest first, without the matches that are still listed as questions. */
const buildHistory = (scoreHistory, xiHistory, listedMatchIds) => {
    const matchIds = new Set([...Object.keys(scoreHistory || {}), ...Object.keys(xiHistory || {})]);
    return [...matchIds].filter((matchId) => !listedMatchIds.has(matchId)).map((matchId) => {
        const score = scoreHistory?.[matchId];
        const xi = xiHistory?.[matchId];
        const meta = score || xi;
        return {
            matchId,
            match: matchTitle(meta),
            kickoffAt: Number(meta.kickoffAt) || null,
            score: score ? scoreText(score.fenerbahce, score.opponent, meta.fenerbahceIsHome) : null,
            result: score ? scoreText(score.actualFenerbahce, score.actualOpponent, meta.fenerbahceIsHome) : null,
            points: score ? Number(score.points) || 0 : null,
            xiCorrect: xi ? Number(xi.correct) || 0 : null
        };
    }).sort((left, right) => (right.kickoffAt || 0) - (left.kickoffAt || 0)).slice(0, MAX_HISTORY);
};

const loadFanDirectory = async ({ database, authService, optionKeys, now = Date.now() }) => {
    const seasonStartYear = getSeasonStartYearForMs(now);
    const read = async (path) => (await database.ref(path).once('value')).val();
    const [records, nextMatch, polls, scores, xi, motm, fanPolls, rank, scoreHistory, xiHistory] = await Promise.all([
        read('notifications'),
        read('cache/nextMatch'),
        read('match_polls'),
        read('predictions/matches'),
        read('predictions/xi/matches'),
        read('motm'),
        read('fanPolls'),
        read(`${RANK_ROOT}/${seasonStartYear}`),
        read('predictions/history'),
        read('predictions/xiHistory')
    ]);

    const questions = [
        ...buildFanPollQuestions(fanPolls),
        ...collectMatches({ nextMatch, scores, xi, motm })
            .flatMap(([matchId, meta]) => buildMatchQuestions(matchId, meta, { polls, scores, xi, motm })),
        ...buildRankQuestions(seasonStartYear, rank)
    ]
        .map((question) => ({
            ...question,
            closesAt: question.closesAt > now ? question.closesAt : null,
            total: question.groups.reduce((sum, { people }) => sum + people.length, 0)
        }))
        .filter((question) => question.kind === 'poll' || question.total > 0);
    const listedMatchIds = new Set(questions.filter(({ kind }) => kind === 'score' || kind === 'xi').map(({ matchId }) => matchId));

    const { fans, truncated } = await listFans(database, authService, records, optionKeys, (uid) => (
        buildHistory(scoreHistory?.[uid], xiHistory?.[uid], listedMatchIds)
    ));
    return { fans, truncated, questions };
};

module.exports = { loadFanDirectory };
