/** Reads SofaScore's match answers for the Turkish cups, which ESPN does not cover. */
const { readSofascoreKicks } = require('./shootout');

const FENERBAHCE_SOFASCORE_ID = 3052;
const FENERBAHCE_ESPN_ID = '436';

const HALFTIME = 31;
// Where each running period starts and which minute it is played to.
const PERIODS = Object.freeze({
    6: { period: 1, from: 0, to: 45, detail: 'First Half' },
    7: { period: 2, from: 45, to: 90, detail: 'Second Half' },
    41: { period: 3, from: 90, to: 105, detail: 'Extra Time' },
    42: { period: 4, from: 105, to: 120, detail: 'Extra Time' }
});
const BREAKS = Object.freeze({
    [HALFTIME]: { period: 1, clock: 'HT', detail: 'Halftime' },
    32: { period: 2, clock: "90'", detail: 'Extra Time Break' },
    33: { period: 3, clock: "105'", detail: 'Extra Time Break' },
    34: { period: 4, clock: "120'", detail: 'Penalties' },
    50: { period: 5, clock: "120'", detail: 'Penalties' }
});

// From the break after 90 minutes on, and both kinds of finish after it.
const EXTRA_TIME_CODES = new Set([32, 33, 34, 41, 42, 50, 110, 120]);
const wentToExtraTime = (code) => EXTRA_TIME_CODES.has(Number(code));

const toCount = (value) => (/^\d+$/.test(String(value ?? '').trim()) ? Number(value) : null);

const AFTER_SHOOTOUT = 120;

/** The shootout has begun or is over. */
const SHOOTOUT_SCORE_CODES = new Set([50, 120]);

/** Breaks and a shootout that only follow a level score in a match played for a winner on the night. */
const LEVEL_CODES = new Set([32, 34, 50, 120]);

const isLevel = (score) => Boolean(score) && score.home === score.away;

const isLowerScore = (score, known) => Boolean(known) && (score.home < known.home || score.away < known.away);

const isSameScore = (left, right) => Boolean(left && right) && left.home === right.home && left.away === right.away;

/** The penalties of both teams. Zeros without a shootout are only empty fields. */
const readKicks = (event) => {
    const [home, away] = [toCount(event?.homeScore?.penalties), toCount(event?.awayScore?.penalties)];
    if (home === null || away === null) return null;
    return home + away > 0 || SHOOTOUT_SCORE_CODES.has(Number(event.status?.code)) ? { home, away } : null;
};

/**
 * Goals without the kicks of a shootout, which `current` may include and
 * `display` leaves out. `known` is the score the match had before; no goal can
 * follow once the shootout has begun. Null when the answer does not tell.
 */
const readGoals = (event, known = null) => {
    const { homeScore, awayScore } = event;
    const code = Number(event.status?.code) || 0;
    const both = (read) => {
        const [home, away] = [read(homeScore), read(awayScore)];
        return home === null || away === null ? null : { home, away };
    };
    const shown = both((score) => toCount(score?.display));
    if (shown) return shown;
    const current = both((score) => toCount(score?.current));
    const kicks = readKicks(event);
    if (!kicks && !SHOOTOUT_SCORE_CODES.has(code)) return current;
    if (!current || !kicks) return known;
    const goals = { home: current.home - kicks.home, away: current.away - kicks.away };
    if (isSameScore(current, known) || isSameScore(goals, known)) return known;
    // A shootout only follows a level score. Level kicks fit both ways of counting.
    const options = (isSameScore(current, goals) ? [current] : [current, goals])
        .filter(({ home, away }) => home === away && home >= 0);
    return options.length === 1 ? options[0] : null;
};

const winnerOfShootout = ({ home, away }) => (home === away ? null : home > away ? 'home' : 'away');

/** Whether a finished shootout can have this score: never level, and won by the named winner. */
const isShootoutResult = (shootout, winner) => {
    const leader = shootout && winnerOfShootout(shootout);
    return Boolean(leader) && (!winner || leader === winner);
};

const nameWinner = (event) => ({ 1: 'home', 2: 'away' }[Number(event?.winnerCode)] || null);

/**
 * The goals of a match that penalties ended, when the answer shows that the
 * score before them lacked a goal. Null otherwise.
 */
const readLateGoals = (event, known, needsWinner) => {
    const kicks = readKicks(event);
    if (Number(event.status.code) !== AFTER_SHOOTOUT || !isShootoutResult(kicks, nameWinner(event))) return null;
    const goals = readGoals(event, known);
    if (!goals || isLowerScore(goals, known) || (needsWinner && !isLevel(goals))) return null;
    return isSameScore(goals, { home: known.home + kicks.home, away: known.away + kicks.away }) ? null : goals;
};

/** pre, in, post, or off for a match that will not be played to its end today. */
const getCupMatchState = (status) => {
    const type = String(status?.type || '').toLowerCase();
    const code = Number(status?.code);
    if (/^(postponed|cancell?ed|abandoned)$/.test(type) || [60, 70, 90].includes(code)) return 'off';
    if (type === 'finished' || [100, 110, 120].includes(code)) return 'post';
    if (type === 'notstarted') return 'pre';
    return type ? 'in' : null;
};

/** The match minute, which moves on between two requests. */
const getCupClock = ({ code, periodStartedAt }, now) => {
    const pause = BREAKS[code];
    if (pause) return pause.clock;
    const running = PERIODS[code];
    if (!running || !(periodStartedAt > 0)) return '';
    const minute = running.from + Math.max(0, Math.floor((now - periodStartedAt) / 60000)) + 1;
    return minute > running.to ? `${running.to}'+${minute - running.to}'` : `${minute}'`;
};

/**
 * The match as the answer describes it. `known` is its score so far, which
 * stays as it is once `isPlayOver`, whatever the shootout does to the numbers,
 * unless the finished match clearly has more goals.
 * `needsWinner` marks a single match for a cup: a shootout there proves that the
 * score is level, so an older answer without the last equaliser is not believed.
 */
const readCupDetail = (event, known = null, isPlayOver = false, needsWinner = false) => {
    const matchState = getCupMatchState(event?.status);
    if (!matchState) return null;
    const code = Number(event.status.code) || 0;
    const mustBeLevel = needsWinner && LEVEL_CODES.has(code);
    const before = mustBeLevel && !isLevel(known) ? null : known;
    const answered = isPlayOver && before && SHOOTOUT_SCORE_CODES.has(code)
        ? readLateGoals(event, before, needsWinner) || before
        : readGoals(event, before);
    const goals = mustBeLevel && !isLevel(answered) ? before : answered;
    if ((matchState === 'in' || matchState === 'post') && !goals) return null;
    const kicks = readKicks(event);
    const winner = nameWinner(event);
    // A finished shootout has a winner; until the answer shows one, its numbers are an older copy.
    const isWrongShootout = matchState === 'post' && kicks !== null && !isShootoutResult(kicks, winner);
    return {
        matchState,
        code,
        periodStartedAt: (Number(event.time?.currentPeriodStartTimestamp) || 0) * 1000,
        score: goals || { home: 0, away: 0 },
        redCards: (toCount(event.homeRedCards) ?? 0) + (toCount(event.awayRedCards) ?? 0),
        shootout: isWrongShootout ? null : kicks,
        isWrongShootout,
        // Kicks that name the other team leave open who won.
        winner: isWrongShootout && !isLevel(kicks) ? null : winner
    };
};

const listIncidents = (answer) => (Array.isArray(answer?.incidents) ? answer.incidents : []);
const minuteOf = (incident) => Number(incident?.time) || 0;
/** SofaScore writes 999 where there is no added time. */
const addedOf = (incident) => {
    const added = Number(incident?.addedTime);
    return added > 0 && added < 100 ? added : 0;
};
const orderOf = (incident) => minuteOf(incident) * 100 + addedOf(incident);

/** Goals from the first to the last, each with the side that it counts for. */
const listGoals = (incidents) => {
    let score = { home: 0, away: 0 };
    return incidents
        .filter((incident) => incident?.incidentType === 'goal')
        .sort((left, right) => (
            (Number(left.homeScore) + Number(left.awayScore)) - (Number(right.homeScore) + Number(right.awayScore))
            || orderOf(left) - orderOf(right)
        ))
        .map((incident) => {
            const next = { home: toCount(incident.homeScore), away: toCount(incident.awayScore) };
            // The running score says whose goal it is, also for an own goal.
            const side = next.home > score.home ? 'home' : next.away > score.away ? 'away' : incident.isHome ? 'home' : 'away';
            if (next.home !== null && next.away !== null) score = next;
            return { incident, side };
        });
};

/**
 * What the incidents alone say about the match, for when the match answer is
 * missing. The list can lack a goal, so it never ends the match.
 */
const readCupIncidents = (answer) => {
    const incidents = listIncidents(answer);
    if (incidents.length === 0) return null;
    const last = listGoals(incidents).at(-1)?.incident;
    const score = { home: toCount(last?.homeScore) ?? 0, away: toCount(last?.awayScore) ?? 0 };
    const periods = incidents.filter((incident) => incident?.incidentType === 'period' && incident.isLive !== true).map(({ text }) => String(text || '').toUpperCase());
    const isHalftime = periods.includes('HT') && !incidents.some((incident) => incident?.incidentType !== 'period' && minuteOf(incident) > 45);
    return {
        matchState: 'in',
        code: isHalftime ? HALFTIME : 0,
        periodStartedAt: 0,
        score,
        shootout: null
    };
};

/**
 * The score once the shootout has begun. The list of goals can hold a last
 * equaliser that the score still lacks; it only counts when no goal is missing in it.
 */
const addListedGoals = (score, answer, needsWinner) => {
    const goals = listGoals(listIncidents(answer));
    const last = goals.at(-1)?.incident;
    const listed = { home: toCount(last?.homeScore), away: toCount(last?.awayScore) };
    if (listed.home === null || listed.away === null || goals.length !== listed.home + listed.away) return score;
    return isLowerScore(listed, score) || (needsWinner && !isLevel(listed)) ? score : listed;
};

/** Whether the penalties in a fixture can be how this match ended. */
const hasPossibleShootout = (match) => isShootoutResult(readKicks(match), nameWinner(match));

/**
 * A match as the fixture list and the site read it: the goals in `display`, and
 * no penalties in a finished match that cannot have ended with them.
 */
const toFixtureScores = (match, goals = readGoals(match)) => {
    const isOver = getCupMatchState(match?.status) === 'post';
    const convert = (score, side) => {
        const { penalties, ...rest } = score || {};
        return {
            ...rest,
            ...(penalties != null && (!isOver || hasPossibleShootout(match)) ? { penalties } : {}),
            ...(goals ? { display: goals[side] } : {})
        };
    };
    return { ...match, homeScore: convert(match.homeScore, 'home'), awayScore: convert(match.awayScore, 'away') };
};

/** The kicks of the shootout, and the score they add up to when SofaScore does not send it. */
const readCupShootout = (score, answer) => {
    const kicks = readSofascoreKicks(listIncidents(answer));
    if (kicks.length === 0) return score;
    const count = (side) => kicks.filter((kick) => kick.side === side && kick.scored).length;
    return { ...(score || { home: count('home'), away: count('away') }), kicks };
};

/**
 * The score after 90 minutes plus stoppage time of a finished match, for the
 * predictions. Null while the answers cannot tell. A match with `needsWinner`
 * only goes to extra time when it is level after 90 minutes.
 */
const getCupRegulationScore = ({ event = null, incidents = null, score, needsWinner = false }) => {
    const goals = listGoals(listIncidents(incidents));
    const isLate = ({ incident }) => minuteOf(incident) > 90;
    const hasExtraTime = wentToExtraTime(event?.status?.code)
        || readKicks(event) !== null
        || [event?.homeScore, event?.awayScore].some((side) => toCount(side?.extra1) !== null)
        || goals.some(isLate)
        || readSofascoreKicks(listIncidents(incidents)).length > 0;
    if (!hasExtraTime) return score;
    const normal = { home: toCount(event?.homeScore?.normaltime), away: toCount(event?.awayScore?.normaltime) };
    if (normal.home !== null && normal.away !== null && normal.home <= score.home && normal.away <= score.away
        && (!needsWinner || isLevel(normal))) return normal;
    // A goal without its minute could belong to either part of the match.
    if (goals.length !== score.home + score.away || goals.some(({ incident }) => minuteOf(incident) <= 0)) return null;
    const count = (side) => goals.filter((goal) => goal.side === side && !isLate(goal)).length;
    const counted = { home: count('home'), away: count('away') };
    return needsWinner && !isLevel(counted) ? null : counted;
};

/** Empty while SofaScore has not sent the minute yet; "0'" would go into the push. */
const formatMinute = (incident) => {
    if (!minuteOf(incident)) return '';
    const added = addedOf(incident);
    return `${minuteOf(incident)}'${added > 0 ? `+${added}'` : ''}`;
};

/** Goals, cards and substitutions in the shape of the ESPN events. */
const buildCupEvents = (answer, teamIds) => {
    const incidents = listIncidents(answer);
    const nameOf = (player) => String(player?.name || '');
    const base = (incident, side) => ({
        clock: formatMinute(incident), team: teamIds[side], player: nameOf(incident.player), type: '',
        isGoal: false, isPenalty: false, isOwnGoal: false, isYellowCard: false, isRedCard: false, isSubstitution: false
    });
    // The running score knows the order of the goals better than their minutes, which can be missing.
    let lastGoal = 0;
    const goals = listGoals(incidents).map(({ incident, side }) => ({
        order: (lastGoal = Math.max(lastGoal, orderOf(incident))),
        event: {
            ...base(incident, side),
            type: 'Goal',
            isGoal: true,
            isPenalty: incident.incidentClass === 'penalty',
            isOwnGoal: incident.incidentClass === 'ownGoal',
            assist: incident.incidentClass === 'ownGoal' ? '' : nameOf(incident.assist1)
        }
    }));
    const others = incidents.flatMap((incident) => {
        const side = incident?.isHome ? 'home' : 'away';
        if (incident?.incidentType === 'card' && incident.rescinded !== true) {
            const isRedCard = /red/i.test(String(incident.incidentClass));
            const event = { ...base(incident, side), type: isRedCard ? 'Red Card' : 'Yellow Card', isRedCard, isYellowCard: !isRedCard };
            return [{ order: orderOf(incident), event: { ...event, player: event.player || String(incident.playerName || '') } }];
        }
        if (incident?.incidentType === 'substitution') {
            return [{
                order: orderOf(incident),
                event: { ...base(incident, side), type: 'Substitution', isSubstitution: true, player: nameOf(incident.playerIn), playerOut: nameOf(incident.playerOut) }
            }];
        }
        return [];
    });
    return [...goals, ...others].sort((left, right) => left.order - right.order).map(({ event }) => event);
};

/**
 * Team ids as the site's club and player cards know them. A SofaScore id is
 * another club at ESPN, so without an ESPN id it is marked as SofaScore's.
 */
const getCupTeam = (team, opponentEspnId) => {
    const espnId = Number(team?.id) === FENERBAHCE_SOFASCORE_ID ? FENERBAHCE_ESPN_ID : opponentEspnId;
    return {
        id: espnId ? String(espnId) : `sofascore-${team?.id}`,
        name: String(team?.name || ''),
        ...(espnId ? { logo: `https://a.espncdn.com/i/teamlogos/soccer/500/${espnId}.png` } : {})
    };
};

const getCupStatusDetail = (code) => (PERIODS[code] || BREAKS[code])?.detail || '';
const getCupPeriod = (code) => (PERIODS[code] || BREAKS[code])?.period || 0;

module.exports = {
    AFTER_SHOOTOUT, HALFTIME, addListedGoals, buildCupEvents, getCupClock, getCupPeriod, getCupStatusDetail, getCupTeam, getCupRegulationScore,
    hasPossibleShootout, isLowerScore, isShootoutResult, readCupDetail, readCupIncidents, readCupShootout, readGoals, toFixtureScores, wentToExtraTime
};
