const { admin, db } = require('../config');
const { isQuietTime } = require('../utils/quietHours');
const { buildSquadNewsPush, planSquadNews } = require('../utils/squadNews');
const { addFeedItem } = require('./notificationFeed');
const { findRecipients, sendToRecipients } = require('./pushDelivery');
const { APP_URL } = require('../constants/site');

const STATE_PATH = 'ops/squadNews';
const SQUAD_URL = `${APP_URL}?sayfa=istatistik`;
/** After an evening match the news waits for the morning instead of following the full-time push. */
const QUIET_FROM_HOUR = 22;

/** Pushes new injuries and suspensions, also the ones card tracking adds by itself. */
const announceSquadNews = async ({ database = db, messaging = admin.messaging(), now = Date.now() } = {}) => {
    if (isQuietTime(now, QUIET_FROM_HOUR)) return [];
    const [entries, state] = await Promise.all([
        database.ref('admin/playerStatus').once('value').then((snapshot) => snapshot.val()),
        database.ref(STATE_PATH).once('value').then((snapshot) => snapshot.val())
    ]);
    // An empty list is not stored by the database, so `startedAt` marks the first run.
    const plan = planSquadNews({ entries, known: state?.startedAt ? state.known || {} : null, now });
    if (!plan) return [];
    await database.ref(STATE_PATH).set({ startedAt: state?.startedAt || now, known: plan.known });
    if (plan.news.length === 0) return [];

    const push = buildSquadNewsPush(plan.news);
    const feedId = `squad-${now}`;
    await addFeedItem({
        id: feedId,
        kind: 'squad',
        title: push.title,
        body: push.body,
        url: SQUAD_URL
    }, { database, now });
    const allNotifications = (await database.ref('notifications').once('value')).val();
    const recipients = findRecipients(allNotifications, 'squadNews');
    if (recipients.length > 0) {
        const result = await sendToRecipients({
            recipients,
            data: { ...push, url: SQUAD_URL, type: 'squad-news', feedId },
            database,
            messaging,
            now
        });
        console.log(`🤕 Squad news: players=${plan.news.length} sent=${result.sent} failed=${result.failed}`);
    }
    return plan.news;
};

module.exports = { announceSquadNews };
