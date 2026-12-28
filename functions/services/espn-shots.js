/**
 * Shot positions from ESPN's commentary feed.
 * Coordinates are percentages of the pitch as the shooting team attacks it:
 * x runs from its own goal line (0) to the opponent's (100), y from the
 * attacker's right touchline (0) to the left one (100).
 */

const SHOOTOUT_PERIOD = 5;

const resolveShotResult = (type) => {
    if (type === 'shot-on-target' || type === 'penalty---saved') return 'saved';
    if (type === 'shot-blocked') return 'blocked';
    if (type === 'shot-hit-woodwork') return 'post';
    if (type === 'shot-off-target' || type === 'penalty---missed') return 'off';
    if (type === 'penalty---scored' || type === 'goal' || type.startsWith('goal---')) return 'goal';
    return null;
};

const toCoordinate = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(100, Math.max(0, number)) : null;
};

/** How a goal was scored, which ESPN only tells in its sentence. */
const describeGoal = (type, text) => {
    const sentence = String(text || '');
    const goal = {};
    if (type === 'goal---header' || /\bheader\b/.test(sentence)) goal.body = 'head';
    else if (/left footed/.test(sentence)) goal.body = 'left';
    else if (/right footed/.test(sentence)) goal.body = 'right';
    if (type === 'goal---free-kick') goal.isFreeKick = true;
    return goal;
};

/** Returns null when ESPN has no positions for the match, which is normal in the league. */
const extractShotsFromSummary = (summaryJson, { withGoalDetails = false } = {}) => {
    const commentary = Array.isArray(summaryJson?.commentary) ? summaryJson.commentary : [];
    const competitors = summaryJson?.header?.competitions?.[0]?.competitors || [];
    // Commentary plays name the team but leave out its id.
    const teamIds = new Map(competitors.map((item) => [item?.team?.displayName, String(item?.team?.id || '')]));
    const seen = new Set();

    const shots = commentary.flatMap((item) => {
        const play = item?.play;
        const result = resolveShotResult(String(play?.type?.type || ''));
        const x = toCoordinate(play?.fieldPositionX);
        const y = toCoordinate(play?.fieldPositionY);
        const team = String(play?.team?.id || teamIds.get(play?.team?.displayName) || '');
        if (!result || !team || x === null || y === null) return [];
        // ESPN sends 0, 0 when the position is unknown.
        if (x === 0 && y === 0) return [];
        if (Number(play?.period?.number) === SHOOTOUT_PERIOD) return [];

        const id = String(play?.id || '');
        if (id && seen.has(id)) return [];
        seen.add(id);

        const shot = {
            clock: play?.clock?.displayValue || '',
            team,
            player: play?.participants?.[0]?.athlete?.displayName || '',
            result,
            x,
            y
        };
        const endX = toCoordinate(play?.fieldPosition2X);
        const endY = toCoordinate(play?.fieldPosition2Y);
        if (endX && endY !== null) Object.assign(shot, { endX, endY });
        if (play.type.type.startsWith('penalty')) shot.isPenalty = true;
        if (withGoalDetails && result === 'goal') Object.assign(shot, describeGoal(play.type.type, item.text));
        return [shot];
    });

    return shots.length > 0 ? shots : null;
};

module.exports = { extractShotsFromSummary };
