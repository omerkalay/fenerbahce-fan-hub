// A season with fewer starts than this also looks at the seasons before.
const MIN_SEASON_STARTS = 8;
// Below this a player keeps the general word from the squad list.
const MIN_STARTS = 3;
// A wide player who starts this often on the other side has no fixed side.
const BOTH_SIDES_SHARE = 0.3;

const FAMILIES = Object.freeze({
    GK: ['GK'],
    CB: ['CB'],
    FB: ['RB', 'LB'],
    DM: ['DM'],
    CM: ['CM'],
    AM: ['AM'],
    W: ['RW', 'LW'],
    ST: ['ST']
});

// ESPN position ids, the same in every league.
const FIXED_ROLES = Object.freeze({
    1: 'GK',
    3: 'CB', 4: 'CB', 5: 'CB',
    6: 'DM', 7: 'DM',
    8: 'LB', 9: 'RB',
    10: 'CM', 11: 'CM', 12: 'CM', 13: 'CM', 15: 'CM',
    14: 'AM',
    19: 'ST', 22: 'ST', 23: 'ST',
    24: 'LW', 25: 'RW',
    32: 'LW', 33: 'RW'
});
const LEFT_MIDFIELDER = 16;
const RIGHT_MIDFIELDER = 17;
const CENTRE_FORWARD = 19;
const LEFT_CENTRE_FORWARD = 20;
const RIGHT_CENTRE_FORWARD = 21;

/**
 * Turns ESPN's position in one starting lineup into a role. ESPN names the
 * central pair of a 4-2-3-1 "left/right midfielder" too, so those two depend
 * on the formation. Returns null when the position is unknown.
 */
const toRole = ({ positionId, formation, lineupPositionIds = [] }) => {
    const id = Number(positionId);
    if (FIXED_ROLES[id]) return FIXED_ROLES[id];

    if (id === LEFT_MIDFIELDER || id === RIGHT_MIDFIELDER) {
        const lines = String(formation || '').split('-').map(Number).filter(Number.isFinite);
        if (lines.length < 3) return null;
        const side = id === LEFT_MIDFIELDER ? 'L' : 'R';
        // Only a line of four or more reaches the touchlines.
        if (!lines.slice(1).some((count) => count >= 4)) return 'CM';
        return lines[0] === 3 ? `${side}B` : `${side}W`;
    }

    if (id === LEFT_CENTRE_FORWARD || id === RIGHT_CENTRE_FORWARD) {
        // Next to a lone striker these two play beside him, otherwise they are the strikers.
        if (!lineupPositionIds.map(Number).includes(CENTRE_FORWARD)) return 'ST';
        return id === LEFT_CENTRE_FORWARD ? 'LW' : 'RW';
    }
    return null;
};

/**
 * The role a player starts in most, or null when there are too few starts to
 * tell. Takes the roles per season, latest first: a start in the latest season
 * counts double, so a player who changed position is not held to the old one.
 */
const pickRole = (seasons) => {
    const starts = seasons.flat().filter(Boolean);
    if (starts.length < MIN_STARTS) return null;
    const counts = {};
    seasons.forEach((roles, index) => {
        for (const role of roles.filter(Boolean)) counts[role] = (counts[role] || 0) + (index === 0 ? 2 : 1);
    });
    const [best] = Object.entries(FAMILIES)
        .map(([family, sides]) => ({ family, sides, weight: sides.reduce((sum, side) => sum + (counts[side] || 0), 0) }))
        .sort((left, right) => right.weight - left.weight);
    if (best.sides.length === 1) return best.sides[0];

    const [main, other] = [...best.sides].sort((left, right) => (counts[right] || 0) - (counts[left] || 0));
    return (counts[other] || 0) / best.weight >= BOTH_SIDES_SHARE ? best.family : main;
};

module.exports = { MIN_SEASON_STARTS, MIN_STARTS, toRole, pickRole };
