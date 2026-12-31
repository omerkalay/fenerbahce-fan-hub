const FULL_ROUNDS = 5;

const toCount = (value) => (/^\d+$/.test(String(value ?? '').trim()) ? Number(value) : null);

/** Whether the kicks can have been taken in this order: the teams take turns and nobody kicks once it is decided. */
const isPossibleOrder = (kicks) => {
    const goals = { home: 0, away: 0 };
    const taken = { home: 0, away: 0 };
    return kicks.every(({ side, scored }, index) => {
        if (index > 0 && side === kicks[index - 1].side) return false;
        const left = (team) => Math.max(FULL_ROUNDS - taken[team], 0);
        const isDecided = taken.home >= FULL_ROUNDS && taken.away >= FULL_ROUNDS
            ? taken.home === taken.away && goals.home !== goals.away
            : goals.home > goals.away + left('away') || goals.away > goals.home + left('home');
        taken[side] += 1;
        if (scored) goals[side] += 1;
        return !isDecided;
    });
};

/** Whether these kicks decide the shootout, so none can be missing from the end of the list. */
const isShootoutOver = (kicks) => {
    if (!Array.isArray(kicks) || kicks.length === 0 || !isPossibleOrder(kicks)) return false;
    const side = kicks.at(-1).side === 'home' ? 'away' : 'home';
    return !isPossibleOrder([...kicks, { side, scored: false }]);
};

const withoutOrder = (kicks) => kicks.map(({ side, player, scored }) => ({ side, player, scored }));

/**
 * ESPN numbers each team's kicks, but sometimes lists the missed ones first;
 * the ids are mostly in the order of play. The first order that can have
 * happened is used.
 */
const orderEspnKicks = (kicks) => {
    const byId = [...kicks].sort((left, right) => left.id - right.id);
    const firstSide = byId[0]?.side;
    const numbered = (first) => [...kicks].sort((left, right) => (
        left.number - right.number || Number(right.side === first) - Number(left.side === first)
    ));
    const orders = [numbered(firstSide), numbered(firstSide === 'home' ? 'away' : 'home'), byId];
    return orders.find(isPossibleOrder) || byId;
};

/** The shootout of an ESPN match as `{ home, away, kicks }`, or null when there was none. */
const readEspnShootout = ({ summaryJson, home, away }) => {
    const sides = { [String(home?.team?.id || '')]: 'home', [String(away?.team?.id || '')]: 'away' };
    const kicks = orderEspnKicks((Array.isArray(summaryJson?.shootout) ? summaryJson.shootout : []).flatMap((team) => (
        (Array.isArray(team?.shots) ? team.shots : []).map((shot) => ({
            side: sides[String(team.id || '')],
            player: String(shot?.player || ''),
            scored: shot?.didScore === true,
            number: Number(shot?.shotNumber) || 0,
            id: Number(shot?.id) || 0
        }))
    )).filter((kick) => kick.side));
    const score = { home: toCount(home?.shootoutScore), away: toCount(away?.shootoutScore) };
    // Without kicks only a real score counts, not the zeros of a match that had no shootout.
    if (kicks.length === 0 && !(score.home + score.away > 0 && score.home !== null && score.away !== null)) return null;
    const count = (side) => kicks.filter((kick) => kick.side === side && kick.scored).length;
    return {
        home: score.home ?? count('home'),
        away: score.away ?? count('away'),
        ...(kicks.length > 0 ? { kicks: withoutOrder(kicks) } : {})
    };
};

/** The same from SofaScore's incidents, which number the kicks of both teams together. */
const readSofascoreKicks = (incidents) => withoutOrder((Array.isArray(incidents) ? incidents : [])
    .filter((incident) => incident?.incidentType === 'penaltyShootout')
    .sort((left, right) => (Number(left.sequence) || 0) - (Number(right.sequence) || 0))
    .map((incident) => ({
        side: incident.isHome ? 'home' : 'away',
        player: String(incident.player?.name || incident.playerName || ''),
        scored: incident.incidentClass === 'scored'
    })));

module.exports = { isPossibleOrder, isShootoutOver, readEspnShootout, readSofascoreKicks };
