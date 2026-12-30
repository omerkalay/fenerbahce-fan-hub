/**
 * UEFA country points ("ülke puanı"), worked out from match results: a win is 2
 * points and a draw 1, halved in qualifying, plus bonuses for the main
 * competitions. A country's season is its clubs' points divided by its clubs.
 */

// Names as ESPN writes them in a venue address.
const COUNTRY_CODES = {
    England: 'eng', Italy: 'ita', Spain: 'esp', Germany: 'ger', France: 'fra', Monaco: 'fra', Portugal: 'por',
    Belgium: 'bel', Netherlands: 'ned', Türkiye: 'tur', Turkiye: 'tur', Turkey: 'tur', Greece: 'gre',
    Czechia: 'cze', 'Czech Republic': 'cze', Poland: 'pol', Denmark: 'den', Norway: 'nor', Cyprus: 'cyp',
    Switzerland: 'sui', Austria: 'aut', Hungary: 'hun', Scotland: 'sco', Croatia: 'cro', Sweden: 'swe',
    Romania: 'rou', Ukraine: 'ukr', Azerbaijan: 'aze', Israel: 'isr', Slovenia: 'svn', Bulgaria: 'bul',
    Slovakia: 'svk', Serbia: 'srb'
};

// Clubs whose home matches are played, or listed by ESPN, in another country.
const CLUB_COUNTRIES = [
    ['ukr', /shakhtar|dynamo ky?i[ey]?v|polissya|cherkasy|zorya|dnipro|kryvbas|karpaty|metalist|ole(?:ks|x)andri[iy]a|vorskla|rukh|kolos|epitsentr|kudrivka|veres|obolon/i],
    ['isr', /maccabi|hapoel|beitar|ironi|bnei/i],
    ['blr', /minsk|zhodino|dinamo brest|grodno|borisov|vitebsk|gomel|slutsk|soligorsk/i],
    ['cze', /sparta prague|slavia prague/i]
];

// Finished seasons as UEFA published them; later seasons are stored by the daily refresh.
const PUBLISHED_SEASONS = {
    2022: { eng: 23, ita: 22.357, esp: 16.571, ger: 17.125, fra: 12.583, por: 12.5, bel: 14.2, ned: 13.5, tur: 11.8, gre: 2.125, cze: 6.75, pol: 7.75, den: 5.9, nor: 5.75, cyp: 5.1, sui: 8.5, aut: 4.9, hun: 5.875, sco: 3.5, cro: 3.375, swe: 6.25, rou: 6.25, ukr: 5.7, aze: 4, isr: 6.25, svn: 2.125, bul: 4.5, svk: 6, srb: 5.375 },
    2023: { eng: 17.375, ita: 21, esp: 16.062, ger: 19.357, fra: 16.25, por: 11, bel: 14.4, ned: 10, tur: 12, gre: 11.4, cze: 13.5, pol: 6.875, den: 8.5, nor: 8, cyp: 3.75, sui: 5.2, aut: 4.8, hun: 4.5, sco: 6.4, cro: 5.875, swe: 1.875, rou: 3.25, ukr: 4.1, aze: 5.875, isr: 8.75, svn: 3.875, bul: 4.375, svk: 5, srb: 1.4 },
    2024: { eng: 29.464, ita: 21.875, esp: 23.892, ger: 18.421, fra: 17.928, por: 16.25, bel: 15.65, ned: 15.25, tur: 10.3, gre: 12.687, cze: 10.55, pol: 11.75, den: 7.656, nor: 11.812, cyp: 10.562, sui: 7.05, aut: 9.65, hun: 6.625, sco: 9.25, cro: 5.875, swe: 11.375, rou: 7.75, ukr: 3.6, aze: 2.875, isr: 2.875, svn: 9.093, bul: 3.625, svk: 4.625, srb: 3.725 },
    2025: { eng: 28.68, ita: 19, esp: 22.093, ger: 21.785, fra: 18.321, por: 20.5, bel: 11.4, ned: 9.979, tur: 11.075, gre: 14.2, cze: 11.025, pol: 15.75, den: 12.25, nor: 8.05, cyp: 12.156, sui: 6.2, aut: 4.1, hun: 7.437, sco: 5, cro: 7.031, swe: 5, rou: 5.75, ukr: 8.312, aze: 5.812, isr: 2.875, svn: 6.375, bul: 5.187, svk: 2.625, srb: 5.75 }
};

const SEASON_COUNT = 5;
const KNOCKOUT_STAGES = ['round-of-16', 'quarterfinals', 'semifinals', 'final'];
const BONUS_RULES = {
    champions: { entry: 6, lowStep: 0.25, highStep: 0.25, knockout: 1.5 },
    europa: { entry: 0, lowStep: 0.25, highStep: 0.25, knockout: 1 },
    conference: { entry: 0, lowStep: 0.125, highStep: 0.25, knockout: 0.5 }
};

// UEFA cuts after three decimals instead of rounding.
const truncate = (value) => Math.floor(value * 1000 + 1e-6) / 1000;
const roundTotal = (value) => Math.round(value * 1000) / 1000;

/** Places 24 to 9 climb by the low step, places 8 to 1 by the high one. */
const placeBonus = (place, { lowStep, highStep }) => {
    if (place > 24) return 0;
    return (25 - Math.max(place, 9)) * lowStep + Math.max(0, 9 - place) * highStep;
};

/** Keeps only what the calculation needs from an ESPN scoreboard event. */
const toCountryPointsMatch = (event, { competitionKey, qualifying }) => {
    const competition = event?.competitions?.[0];
    const competitors = Array.isArray(competition?.competitors) ? competition.competitors : [];
    const side = (homeAway) => {
        const item = competitors.find((candidate) => candidate?.homeAway === homeAway);
        const id = item?.team?.id ?? item?.id;
        if (id == null) return null;
        const score = Number.parseInt(String(item.score ?? ''), 10);
        return { id: String(id), name: String(item.team?.displayName || ''), score: Number.isFinite(score) ? score : null };
    };
    const home = side('home');
    const away = side('away');
    if (!event?.id || !home || !away) return null;
    const type = event.status?.type || competition.status?.type || {};
    return {
        id: String(event.id),
        seasonStartYear: Number(event.season?.year),
        stage: String(event.season?.slug || ''),
        competitionKey,
        qualifying,
        completed: type.completed === true && home.score != null && away.score != null,
        country: competition.venue?.address?.country || null,
        neutral: competition.neutralSite === true,
        home,
        away
    };
};

const findClubCountries = (matches) => {
    const counts = new Map();
    const names = new Map();
    for (const match of matches) {
        names.set(match.home.id, match.home.name);
        names.set(match.away.id, match.away.name);
        if (!match.country || match.neutral || match.stage === 'final') continue;
        const club = counts.get(match.home.id) || new Map();
        club.set(match.country, (club.get(match.country) || 0) + 1);
        counts.set(match.home.id, club);
    }
    return new Map([...names].map(([id, name]) => {
        const known = CLUB_COUNTRIES.find(([, pattern]) => pattern.test(name));
        if (known) return [id, known[0]];
        const [country] = [...(counts.get(id) || [])].sort((left, right) => right[1] - left[1])[0] || [];
        return [id, COUNTRY_CODES[country] || null];
    }));
};

/** UEFA's order: points, goal difference, goals, away goals, wins, away wins. */
const rankLeaguePhase = (matches) => {
    const table = new Map();
    for (const { home, away } of matches) {
        for (const [team, other, isAway] of [[home, away, false], [away, home, true]]) {
            const row = table.get(team.id) || { id: team.id, order: [0, 0, 0, 0, 0, 0] };
            const won = team.score > other.score;
            const points = won ? 3 : team.score === other.score ? 1 : 0;
            const add = [points, team.score - other.score, team.score, isAway ? team.score : 0, won ? 1 : 0, won && isAway ? 1 : 0];
            row.order = row.order.map((value, index) => value + add[index]);
            table.set(team.id, row);
        }
    }
    return [...table.values()].sort((left, right) => {
        const index = left.order.findIndex((value, position) => value !== right.order[position]);
        return index < 0 ? 0 : right.order[index] - left.order[index];
    });
};

/** Every club's points this season, with its country. */
const calculateClubPoints = (matches) => {
    const countries = findClubCountries(matches);
    const clubs = new Map();
    const clubOf = (team) => {
        if (!clubs.has(team.id)) {
            clubs.set(team.id, { id: team.id, name: team.name, country: countries.get(team.id), points: 0, played: 0 });
        }
        return clubs.get(team.id);
    };

    for (const match of matches) {
        if (!match.completed) continue;
        for (const [team, other] of [[match.home, match.away], [match.away, match.home]]) {
            const points = team.score > other.score ? 2 : team.score === other.score ? 1 : 0;
            const club = clubOf(team);
            club.points += match.qualifying ? points / 2 : points;
            club.played += 1;
        }
    }

    for (const [competitionKey, rules] of Object.entries(BONUS_RULES)) {
        const main = matches.filter((match) => match.competitionKey === competitionKey && !match.qualifying);
        const leaguePhase = main.filter((match) => match.stage === 'league-phase');
        const entrants = new Map(leaguePhase.flatMap(({ home, away }) => [[home.id, home], [away.id, away]]));
        entrants.forEach((team) => { clubOf(team).points += rules.entry; });

        const lastSixteen = new Set();
        if (leaguePhase.length > 0 && leaguePhase.every((match) => match.completed)) {
            rankLeaguePhase(leaguePhase).forEach(({ id }, index) => {
                clubs.get(id).points += placeBonus(index + 1, rules);
                // The top eight go straight to the last sixteen.
                if (index < 8) lastSixteen.add(id);
            });
        }
        for (const stage of KNOCKOUT_STAGES) {
            const reached = stage === 'round-of-16' ? lastSixteen : new Set();
            main.filter((match) => match.stage === stage).forEach(({ home, away }) => {
                // An undrawn tie lists placeholders, not clubs from the league phase.
                [home.id, away.id].filter((id) => entrants.has(id)).forEach((id) => reached.add(id));
            });
            reached.forEach((id) => { clubs.get(id).points += rules.knockout; });
        }
    }
    return [...clubs.values()];
};

const calculateSeason = (clubs) => {
    const totals = {};
    for (const { country, points } of clubs) {
        if (!country) continue;
        totals[country] = totals[country] || { points: 0, clubs: 0 };
        totals[country].points += points;
        totals[country].clubs += 1;
    }
    return Object.fromEntries(Object.entries(totals).map(([code, total]) => [
        code, { value: truncate(total.points / total.clubs), clubs: total.clubs }
    ]));
};

/** The five-season ranking. Null when an earlier season is missing, since every total would be wrong. */
const buildCountryRanking = ({ season, seasonStartYear, storedSeasons = {} }) => {
    const earlier = Array.from({ length: SEASON_COUNT - 1 }, (_, index) => seasonStartYear - SEASON_COUNT + 1 + index)
        .map((year) => PUBLISHED_SEASONS[year] || storedSeasons?.[year]);
    if (earlier.some((values) => !values)) return null;
    const codes = new Set([...Object.keys(season), ...earlier.flatMap((values) => Object.keys(values))]);
    return [...codes]
        .map((code) => {
            const value = season[code]?.value ?? 0;
            const total = earlier.reduce((sum, values) => sum + (Number(values[code]) || 0), value);
            return { code, clubs: season[code]?.clubs ?? 0, season: value, total: roundTotal(total) };
        })
        .sort((left, right) => right.total - left.total)
        .map((row, index) => ({ ...row, rank: index + 1 }));
};

module.exports = {
    PUBLISHED_SEASONS,
    SEASON_COUNT,
    placeBonus,
    toCountryPointsMatch,
    calculateClubPoints,
    findClubCountries,
    calculateSeason,
    buildCountryRanking
};
