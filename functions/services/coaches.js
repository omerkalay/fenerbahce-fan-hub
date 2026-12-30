const { db } = require('../config');
const { COACH_SPELLS } = require('../constants/coachSpells');
const { fetchWithTimeout } = require('../utils/fetchWithTimeout');
const { fetchEspnJson } = require('./opponentAnalysis');
const { loadResults } = require('./pastMeetings');

const COACHES_PATH = 'cache/coaches';
const WIKIDATA_URL = 'https://query.wikidata.org/sparql';
const FENERBAHCE_WIKIDATA_ID = 'Q6601875';
const REQUEST_TIMEOUT_MS = 30_000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Wikidata often lists one coach twice with days in between. */
const SAME_SPELL_MS = 14 * DAY_MS;
/** A year or a month alone says too little about who coached which match. */
const DAY_PRECISION = 11;
const MAX_SPELLS = 10;
/** One match on the bench between two coaches is not a record. */
const MIN_FINISHED_MATCHES = 2;

const LATEST_CHECKED_START = COACH_SPELLS[COACH_SPELLS.length - 1].start;

const QUERY = `SELECT ?name ?start ?startPrecision ?end ?endPrecision WHERE {
  { wd:${FENERBAHCE_WIKIDATA_ID} p:P286 ?spell. ?spell ps:P286 ?coach. }
  UNION { ?coach p:P6087 ?spell. ?spell ps:P6087 wd:${FENERBAHCE_WIKIDATA_ID}. }
  ?spell pqv:P580 [ wikibase:timeValue ?start; wikibase:timePrecision ?startPrecision ].
  OPTIONAL { ?spell pqv:P582 [ wikibase:timeValue ?end; wikibase:timePrecision ?endPrecision ] }
  FILTER(?start >= "${LATEST_CHECKED_START.slice(0, 4)}-01-01T00:00:00Z"^^xsd:dateTime)
  OPTIONAL { ?coach rdfs:label ?nameTr FILTER(LANG(?nameTr) = "tr") }
  OPTIONAL { ?coach rdfs:label ?nameEn FILTER(LANG(?nameEn) = "en") }
  BIND(COALESCE(?nameTr, ?nameEn) AS ?name)
}`;

const toDay = (value, precision) => (
    Number(precision?.value) >= DAY_PRECISION ? String(value?.value || '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null : null
);

const parseSpells = (bindings) => (Array.isArray(bindings) ? bindings : [])
    .map(({ name, start, startPrecision, end, endPrecision }) => ({
        name: String(name?.value || '').trim(),
        start: toDay(start, startPrecision),
        end: toDay(end, endPrecision)
    }))
    .filter(({ name, start }) => name && start);

const fetchWikidataSpells = async (fetchImpl) => {
    const response = await fetchImpl(`${WIKIDATA_URL}?query=${encodeURIComponent(QUERY)}`, {
        headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'FanHub/1.0' }
    }, REQUEST_TIMEOUT_MS);
    if (!response.ok) throw new Error(`Wikidata responded ${response.status}`);
    return parseSpells((await response.json())?.results?.bindings);
};

/** The checked coaches, then everyone who came after them. */
const mergeSpells = (known, listed, now) => {
    const spells = known.map((spell) => ({ ...spell }));
    const today = new Date(now).toISOString().slice(0, 10);
    const timeOf = (day) => new Date(day).getTime();
    const sorted = [...listed].sort((left, right) => left.start.localeCompare(right.start));
    for (const { name, start, end } of sorted) {
        const last = spells[spells.length - 1];
        if (start > today) continue;
        const isSameSpell = name === last.name && (!last.end || timeOf(start) - timeOf(last.end) < SAME_SPELL_MS);
        if (isSameSpell) {
            if (!last.end && end && end > last.start && end <= today) last.end = end;
            continue;
        }
        if (timeOf(start) - timeOf(last.start) < SAME_SPELL_MS) continue;
        // Whoever came next ended the spell before.
        const dayBefore = new Date(timeOf(start) - DAY_MS).toISOString().slice(0, 10);
        if (!last.end || last.end > dayBefore) last.end = dayBefore;
        spells.push({ name, start, end: end && end <= today ? end : null });
    }
    return spells;
};

/** Every coach with their matches, the newest first. */
const buildCoaches = (spells, results) => spells
    .map((spell) => {
        const matches = results
            .filter(({ date }) => {
                const day = date.slice(0, 10);
                return day >= spell.start && (!spell.end || day <= spell.end);
            })
            .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());
        const wins = matches.filter((match) => match.fenerbahceScore > match.opponentScore).length;
        const draws = matches.filter((match) => match.fenerbahceScore === match.opponentScore).length;
        return { ...spell, wins, draws, losses: matches.length - wins - draws, matches };
    })
    .filter(({ end, matches }) => matches.length >= (end ? MIN_FINISHED_MATCHES : 1))
    .reverse()
    .slice(0, MAX_SPELLS);

/**
 * Counts each coach's league and European matches. When Wikidata does not
 * answer, the coaches known since the last good answer stay.
 */
const refreshCoaches = async ({ seasonStartYear, database = db, fetchJson = fetchEspnJson, fetchImpl = fetchWithTimeout, now = Date.now() }) => {
    const results = await loadResults({ currentSeason: seasonStartYear, database, fetchJson });
    let listed;
    try {
        listed = await fetchWikidataSpells(fetchImpl);
    } catch (error) {
        console.warn('Coach list refresh failed:', error?.message || error);
        listed = (await database.ref(`${COACHES_PATH}/listed`).once('value')).val() || [];
    }
    const coaches = buildCoaches(mergeSpells(COACH_SPELLS, listed, now), results);
    if (coaches.length > 0) await database.ref(COACHES_PATH).set({ updatedAt: now, listed, coaches });
    return coaches;
};

module.exports = { COACHES_PATH, buildCoaches, mergeSpells, parseSpells, refreshCoaches };
