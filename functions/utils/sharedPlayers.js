/** Players who wore both shirts, from Wikidata's list of everyone who played for Fenerbahçe. */

const MIN_SHARED_PLAYERS = 3;
const MAX_CAREER_YEARS = 22;

// Club-type abbreviations differ between ESPN and Wikidata ("Gençlerbirliği SK", "Villarreal CF").
const CLUB_TYPE_WORDS = new Set(['sk', 'fk', 'fc', 'sfk', 'cf', 'as', 'ac', 'cfp', 'sl', 'afc', 'ss', 'jk', 'kv', 'nk']);

// ESPN names that share no wording with Wikidata's label.
const CLUB_ALIASES = {
    'erzurum bb': 'erzurumspor',
    internazionale: 'inter milan',
    marseille: 'olympique de marseille',
    lyon: 'olympique lyonnais',
    psv: 'psv eindhoven',
    'athletic club': 'athletic bilbao'
};

const plainText = (value) => String(value || '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/ø/g, 'o')
    .replace(/\./g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const clubKey = (name) => {
    const words = plainText(name).split(' ');
    const key = words.filter((word) => !CLUB_TYPE_WORDS.has(word)).join(' ') || words.join(' ');
    return CLUB_ALIASES[key] || key;
};

const isSamePerson = (left, right) => {
    const [short, long] = [plainText(left).split(' '), plainText(right).split(' ')].sort((a, b) => a.length - b.length);
    return short.length > 1 && short.every((word) => long.includes(word));
};

const toYear = (value) => {
    const year = Number.parseInt(String(value || '').slice(0, 4), 10);
    return Number.isFinite(year) ? year : null;
};

/** Joins the years of loans and contracts that touch; an unknown end shows as "?". */
const formatYears = (spells, isCurrent) => {
    const merged = [];
    for (const [start, end] of [...spells].sort((left, right) => left[0] - right[0] || (right[1] || 0) - (left[1] || 0))) {
        const last = merged[merged.length - 1];
        if (last && last[0] === start && !end) continue;
        if (last && last[1] && start <= last[1]) last[1] = end ? Math.max(last[1], end) : null;
        else merged.push([start, end || null]);
    }
    return merged.map(([start, end], index) => {
        if (end) return start === end ? String(start) : `${start}-${end}`;
        return `${start}-${isCurrent && index === merged.length - 1 ? '' : '?'}`;
    }).join(', ');
};

/** Groups the flat Wikidata answer by player. Spells without a start year are left out. */
const parseClubPlayers = (bindings, fenerbahceId) => {
    const players = new Map();
    for (const row of Array.isArray(bindings) ? bindings : []) {
        const name = row?.name?.value;
        const start = toYear(row?.start?.value);
        const clubId = String(row?.club?.value || '').split('/').pop();
        if (!name || !start || !clubId) continue;
        const id = String(row.player?.value || '').split('/').pop();
        const player = players.get(id) || { name, known: Number(row.known?.value) || 0, clubs: {} };
        const club = player.clubs[clubId] || { names: [], spells: [] };
        for (const label of [row.clubTr?.value, row.clubEn?.value]) {
            if (label && !club.names.includes(label)) club.names.push(label);
        }
        const spell = [start, toYear(row.end?.value) || 0];
        if (!club.spells.some(([from, to]) => from === spell[0] && to === spell[1])) club.spells.push(spell);
        player.clubs[clubId] = club;
        players.set(id, player);
    }
    return [...players.values()].flatMap(({ name, known, clubs }) => {
        const { [fenerbahceId]: fenerbahce, ...others } = clubs;
        if (!fenerbahce || Object.keys(others).length === 0) return [];
        return [{ name, known, fenerbahce: fenerbahce.spells, clubs: Object.values(others) }];
    });
};

/**
 * Players at either club today come first, then the best known. Too few names
 * would not be worth a section, unless one of them is playing right now.
 */
const findSharedPlayers = ({ players, opponentName, squad = [], opponentSquad = [], bothShirts = [], now = Date.now() }) => {
    const target = clubKey(opponentName);
    if (!target) return [];
    const isIn = (members, name) => members.some((member) => isSamePerson(member?.name, name));
    // A namesake from decades ago must not pass for today's player.
    const firstPossibleYear = new Date(now).getUTCFullYear() - MAX_CAREER_YEARS;
    const shared = (Array.isArray(players) ? players : []).flatMap((player) => {
        const spells = (player.clubs || [])
            .filter((club) => (club.names || []).some((name) => clubKey(name) === target))
            .flatMap((club) => club.spells);
        const isPlaying = [...spells, ...player.fenerbahce].every(([start]) => start >= firstPossibleYear);
        const isOurs = isPlaying && isIn(squad, player.name);
        const isTheirs = isPlaying && !isOurs && isIn(opponentSquad, player.name);
        // Wikidata often learns of a transfer late, today's squads already know it.
        if (spells.length === 0 && !isTheirs && !(isOurs && isIn(bothShirts, player.name))) return [];
        return [{
            name: player.name,
            known: player.known || 0,
            fenerbahceYears: formatYears(player.fenerbahce, isOurs),
            opponentYears: formatYears(spells, isTheirs),
            ...((isOurs || isTheirs) && { playsFor: isOurs ? 'fenerbahce' : 'opponent' })
        }];
    });
    for (const { name, playsFor } of bothShirts) {
        if (shared.some((player) => player.playsFor && isSamePerson(player.name, name))) continue;
        shared.push({ name, known: 0, fenerbahceYears: '', opponentYears: '', playsFor });
    }
    if (shared.length < MIN_SHARED_PLAYERS && !shared.some((player) => player.playsFor)) return [];
    return shared
        .sort((left, right) => Number(Boolean(right.playsFor)) - Number(Boolean(left.playsFor)) || right.known - left.known)
        .map(({ known: _known, ...player }) => player);
};

module.exports = { MIN_SHARED_PLAYERS, clubKey, formatYears, parseClubPlayers, findSharedPlayers };
