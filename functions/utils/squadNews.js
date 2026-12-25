const { asArray } = require('./cardTracking');

const NEWS_STATUSES = new Set(['injured', 'suspended']);
/** The admin can still correct a new entry for this long before fans hear about it. */
const SETTLE_MS = 10 * 60 * 1000;
/** An entry that comes back within this time was only corrected, so it is no news. */
const REMEMBER_GONE_MS = 2 * 24 * 60 * 60 * 1000;

const toKnown = (entry) => ({ status: entry.status, goneAt: null });

/**
 * Compares the live injury and suspension list with what fans already heard.
 * The first run only records the list. Returns the entries that are news and
 * the list to remember, or null while nothing has to be stored.
 */
const planSquadNews = ({ entries, known, now }) => {
    const current = asArray(entries).filter((entry) => entry.playerId && NEWS_STATUSES.has(entry.status));
    const byId = new Map(current.map((entry) => [String(entry.playerId), entry]));
    if (!known) {
        return { news: [], known: Object.fromEntries([...byId].map(([id, entry]) => [id, toKnown(entry)])) };
    }

    const news = current.filter((entry) => known[entry.playerId]?.status !== entry.status);
    if (news.some((entry) => Number(entry.updatedAt) > now - SETTLE_MS)) return null;

    const next = Object.fromEntries([...byId].map(([id, entry]) => [id, toKnown(entry)]));
    let changed = news.length > 0;
    for (const [id, entry] of Object.entries(known)) {
        if (byId.has(id)) {
            if (entry.goneAt) changed = true;
            continue;
        }
        const goneAt = entry.goneAt || now;
        if (now - goneAt < REMEMBER_GONE_MS) next[id] = { ...entry, goneAt };
        if (!entry.goneAt || !next[id]) changed = true;
    }
    return changed ? { news, known: next } : null;
};

const describeEntry = (entry) => {
    const name = String(entry.name || '').trim();
    const returnText = entry.returnDate ? `Dönüş: ${entry.returnDate}` : '';
    if (entry.status === 'injured') {
        return {
            title: `${name} sakat`,
            body: [entry.detail, returnText].filter(Boolean).join(' · ') || 'Sakatlar listesine eklendi.'
        };
    }
    if (entry.auto !== true) {
        return {
            title: `${name} cezalı`,
            body: [entry.detail, returnText].filter(Boolean).join(' · ') || 'Cezalılar listesine eklendi.'
        };
    }
    // A yellow card ban only counts in the league, a red card ban also in the cup.
    return {
        title: `${name} cezalı`,
        body: /sarı kart/.test(String(entry.detail || '')) ? 'Sıradaki lig maçında yok.' : 'Sıradaki lig veya kupa maçında yok.'
    };
};

/** One push for everything that is new. */
const buildSquadNewsPush = (news) => {
    if (news.length === 1) return describeEntry(news[0]);
    const names = (status) => news.filter((entry) => entry.status === status).map((entry) => entry.name).join(', ');
    const suspended = names('suspended');
    const injured = names('injured');
    return {
        title: `${news.length} oyuncumuzdan haber var`,
        body: [suspended && `Cezalı: ${suspended}`, injured && `Sakat: ${injured}`].filter(Boolean).join(' · ')
    };
};

module.exports = { buildSquadNewsPush, planSquadNews };
