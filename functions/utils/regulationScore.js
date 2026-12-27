const REGULATION_PERIODS = 2;
const EXTRA_TIME_PERIODS = 4;
const REGULATION_MINUTES = 90;

const toGoalCount = (value) => {
    const text = String(value ?? '').trim();
    return /^\d+$/.test(text) ? Number(text) : null;
};

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** ESPN keeps a match that went past 90 minutes in period 3 or later, also after the whistle. */
const wentToExtraTime = (status) => (
    Number(status?.period) > REGULATION_PERIODS
    || /_(AET|PEN)$/i.test(String(status?.type?.name || ''))
);

/**
 * One team's goals in the two normal halves, from ESPN's goals per period.
 * Null when the periods do not add up to the score, so a half-updated answer is never used.
 */
const goalsFromPeriods = (linescores, finalGoals) => {
    const goals = (Array.isArray(linescores) ? linescores : [])
        .slice(0, EXTRA_TIME_PERIODS)
        .map((period) => toGoalCount(period?.displayValue ?? period?.value));
    if (goals.length < REGULATION_PERIODS || goals.includes(null) || sum(goals) !== finalGoals) return null;
    return sum(goals.slice(0, REGULATION_PERIODS));
};

/** The same count from the goal list; "90'+4'" still belongs to the second half. */
const goalsFromDetails = (details, teamId, finalGoals) => {
    const goals = (Array.isArray(details) ? details : [])
        .filter((detail) => detail?.scoringPlay && !detail.shootout && String(detail.team?.id || '') === String(teamId || ''));
    const minutes = goals.map((goal) => Number.parseInt(goal.clock?.displayValue, 10));
    if (goals.length !== finalGoals || minutes.some((minute) => !Number.isInteger(minute))) return null;
    return minutes.filter((minute) => minute <= REGULATION_MINUTES).length;
};

/**
 * The score after 90 minutes plus stoppage time. Equals the final score unless
 * the match went to extra time, and is null while ESPN's data cannot tell.
 */
const getRegulationScore = ({ status, home, away, summaryCompetitors, details }) => {
    const final = { home: toGoalCount(home?.score), away: toGoalCount(away?.score) };
    if (final.home == null || final.away == null) return null;
    if (!wentToExtraTime(status)) return final;

    const linescoresOf = (side) => (Array.isArray(summaryCompetitors) ? summaryCompetitors : [])
        .find((competitor) => competitor?.homeAway === side)?.linescores;
    const fromPeriods = {
        home: goalsFromPeriods(linescoresOf('home'), final.home),
        away: goalsFromPeriods(linescoresOf('away'), final.away)
    };
    if (fromPeriods.home != null && fromPeriods.away != null) return fromPeriods;

    const fromDetails = {
        home: goalsFromDetails(details, home?.team?.id, final.home),
        away: goalsFromDetails(details, away?.team?.id, final.away)
    };
    return fromDetails.home != null && fromDetails.away != null ? fromDetails : null;
};

module.exports = { getRegulationScore, wentToExtraTime };
