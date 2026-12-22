const { pickCardActorNameFromSummaryItem } = require('../services/espn-helpers');

const FENERBAHCE_ESPN_ID = '436';
// TFF bans a player for one league match on every fourth league yellow card.
const YELLOWS_PER_BAN = 4;

// ESPN registers a few players under another given name.
const ESPN_NAME_ALIASES = Object.freeze({
    'munir mercan': 'levent mercan'
});

const asArray = (value) => Array.isArray(value)
    ? value.filter(Boolean)
    : (value && typeof value === 'object' ? Object.values(value).filter(Boolean) : []);

const normalizeName = (value) => {
    const key = String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[ıİ]/g, 'i')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    return ESPN_NAME_ALIASES[key] || key;
};

const isSubset = (tokens, others) => tokens.every((token) => others.includes(token));

/** Finds the one squad player an ESPN name can belong to, or null when it is unclear. */
const matchSquadPlayer = (name, squad) => {
    const key = normalizeName(name);
    if (!key) return null;
    const players = asArray(squad).filter((player) => player.id != null && player.name);
    const exact = players.filter((player) => normalizeName(player.name) === key);
    if (exact.length > 0) return exact.length === 1 ? exact[0] : null;

    const tokens = key.split(' ');
    const partial = players.filter((player) => {
        const squadTokens = normalizeName(player.name).split(' ');
        return isSubset(tokens, squadTokens) || isSubset(squadTokens, tokens);
    });
    return partial.length === 1 ? partial[0] : null;
};

const toCount = (statistics, name) => {
    const value = Number(asArray(statistics).find((stat) => stat?.name === name)?.displayValue);
    return Number.isFinite(value) ? value : null;
};

/**
 * Reads Fenerbahçe's cards from an ESPN match summary. A second yellow arrives
 * as a yellow plus a red, so the red player's earlier yellow may be missing
 * from ESPN's team total. `complete` is false when ESPN counts more cards than
 * it names.
 */
const extractMatchCards = (summary) => {
    const cards = [];
    let unnamed = 0;
    for (const item of asArray(summary?.keyEvents)) {
        const type = String(item?.type?.type || '').toLowerCase();
        const isRed = type.includes('red-card');
        if (!isRed && !type.includes('yellow-card')) continue;
        if (String(item?.team?.id || '') !== FENERBAHCE_ESPN_ID) continue;
        const athlete = asArray(item?.participants).find((participant) => participant?.athlete)?.athlete;
        const name = String(athlete?.displayName || pickCardActorNameFromSummaryItem(item) || '').trim();
        if (!name) {
            unnamed += 1;
            continue;
        }
        cards.push({
            playerKey: /^\d+$/.test(String(athlete?.id || '')) ? String(athlete.id) : `n-${normalizeName(name).replace(/ /g, '-')}`,
            name,
            kind: isRed ? 'red' : 'yellow'
        });
    }

    const team = asArray(summary?.boxscore?.teams).find((entry) => String(entry?.team?.id) === FENERBAHCE_ESPN_ID);
    const yellowTotal = toCount(team?.statistics, 'yellowCards');
    const redTotal = toCount(team?.statistics, 'redCards');
    const yellows = cards.filter((card) => card.kind === 'yellow').length;
    const reds = cards.length - yellows;
    return {
        cards,
        complete: unnamed === 0
            && yellowTotal !== null
            && yellows + reds >= yellowTotal
            && reds >= (redTotal || 0)
    };
};

/**
 * Counts league cards per player and works out who misses the next match.
 * Yellows from a match the player was sent off in do not count. A yellow ban
 * is served in the next league match, a red card ban in the next domestic one.
 */
const computeCardCounts = ({ matches, adjustments = {}, cupMatchTimes = [] }) => {
    const played = asArray(matches)
        .filter((match) => Number.isFinite(Number(match.date)))
        .sort((left, right) => left.date - right.date);
    const players = new Map();

    played.forEach((match, index) => {
        const isLatest = index === played.length - 1;
        const perPlayer = new Map();
        for (const card of asArray(match.cards)) {
            const entry = perPlayer.get(card.playerKey) || { name: card.name, yellows: 0, red: false };
            if (card.kind === 'red') entry.red = true;
            else entry.yellows += 1;
            perPlayer.set(card.playerKey, entry);
        }

        for (const [playerKey, { name, yellows, red }] of perPlayer) {
            const player = players.get(playerKey) || { playerKey, name, yellows: 0, reds: 0, ban: null };
            player.name = name;
            if (red || yellows > 1) {
                player.reds += 1;
                const served = !isLatest || cupMatchTimes.some((time) => time > match.date);
                if (!served) player.ban = 'red';
            } else {
                player.yellows += 1;
                if (isLatest && player.yellows % YELLOWS_PER_BAN === 0) player.ban = 'yellow';
            }
            players.set(playerKey, player);
        }
    });

    const latestDate = played.at(-1)?.date ?? null;
    for (const player of players.values()) {
        const adjustment = adjustments?.[player.playerKey];
        const delta = Number(adjustment?.delta) || 0;
        player.adjustment = delta;
        if (delta === 0) continue;
        const before = player.yellows;
        player.yellows = Math.max(0, before + delta);
        if (player.ban === 'red') continue;
        // A correction itself only decides a ban until the next league match.
        const current = Number(adjustment.leagueDate) === latestDate;
        const crossed = Math.floor(player.yellows / YELLOWS_PER_BAN) > Math.floor(before / YELLOWS_PER_BAN);
        const booked = asArray(played.at(-1)?.cards).some((card) => card.playerKey === player.playerKey);
        const onThreshold = player.yellows > 0 && player.yellows % YELLOWS_PER_BAN === 0;
        player.ban = onThreshold && (booked || (current && crossed)) ? 'yellow' : null;
    }

    return [...players.values()].sort((left, right) => (
        right.yellows - left.yellows || left.name.localeCompare(right.name, 'tr')
    ));
};

/** Turns the counts into status entries for players who are still in the squad. */
const buildCardStatuses = (counts, squad) => {
    const statuses = [];
    for (const player of counts) {
        const squadPlayer = matchSquadPlayer(player.name, squad);
        if (!squadPlayer) continue;
        let status = null;
        let detail = '';
        if (player.ban === 'red') {
            status = 'suspended';
            detail = 'Kırmızı kart cezası';
        } else if (player.ban === 'yellow') {
            status = 'suspended';
            detail = `Lig cezalısı · ${player.yellows} sarı kart`;
        } else if (player.yellows % YELLOWS_PER_BAN === YELLOWS_PER_BAN - 1) {
            status = 'card-risk';
            detail = `${player.yellows} sarı kart`;
        }
        if (!status) continue;
        statuses.push({
            playerId: String(squadPlayer.id),
            source: 'squad',
            name: String(squadPlayer.name).trim(),
            status,
            detail,
            returnDate: '',
            auto: true,
            signature: `${status}:${player.yellows}:${player.reds}`
        });
    }
    return statuses;
};

/**
 * Joins the admin's own entries with the automatic ones. The admin always
 * wins: a player with a manual entry gets no automatic one, and a removed
 * automatic entry stays away until that player's card situation changes.
 */
const mergeCardStatuses = ({ manual, automatic, hidden = {}, previous = [], now }) => {
    const manualIds = new Set(manual.map((entry) => entry.playerId));
    const manualNames = new Set(manual.map((entry) => normalizeName(entry.name)));
    const previousAuto = new Map(previous.filter((entry) => entry.auto).map((entry) => [entry.playerId, entry]));
    const added = automatic
        .filter((entry) => (
            !manualIds.has(entry.playerId)
            && !manualNames.has(normalizeName(entry.name))
            && hidden?.[entry.playerId] !== entry.signature
        ))
        .map(({ signature: _signature, ...entry }) => {
            const before = previousAuto.get(entry.playerId);
            const unchanged = before && before.status === entry.status && before.detail === entry.detail;
            return { ...entry, updatedAt: unchanged ? before.updatedAt : now };
        });
    return [...manual, ...added];
};

module.exports = {
    YELLOWS_PER_BAN,
    asArray,
    normalizeName,
    matchSquadPlayer,
    extractMatchCards,
    computeCardCounts,
    buildCardStatuses,
    mergeCardStatuses
};
