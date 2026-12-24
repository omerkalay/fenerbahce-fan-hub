/**
 * Copies SofaScore ratings, keyed by shirt number, onto one side of an ESPN
 * lineup. Players without a rating are left as they are.
 */
const applyLineupRatings = (lineups, side, ratings) => {
    if (!lineups || (side !== 'home' && side !== 'away') || !lineups[side] || !(ratings instanceof Map) || ratings.size === 0) {
        return lineups;
    }
    const rate = (players) => (Array.isArray(players) ? players : []).map((player) => {
        const rating = Number(ratings.get(String(player?.jersey ?? '').trim()));
        return Number.isFinite(rating) && rating > 0
            ? { ...player, rating: Math.round(rating * 10) / 10 }
            : player;
    });
    return {
        ...lineups,
        [side]: {
            ...lineups[side],
            starters: rate(lineups[side].starters),
            bench: rate(lineups[side].bench)
        }
    };
};

const ratingsFromBallot = (ballot) => new Map(
    (Array.isArray(ballot?.candidates) ? ballot.candidates : [])
        .filter((candidate) => Number.isFinite(Number(candidate?.rating)) && Number(candidate.rating) > 0)
        .map((candidate) => [String(candidate.key), Number(candidate.rating)])
);

/**
 * Keeps the saved ratings when a stored lineup is replaced by a fresh ESPN
 * one, which never carries any.
 */
const carryLineupRatings = (previous, next) => ['home', 'away'].reduce((lineups, side) => {
    const players = [previous?.[side]?.starters, previous?.[side]?.bench]
        .flatMap((list) => (Array.isArray(list) ? list : []));
    const ratings = new Map(players
        .filter((player) => player?.jersey && Number(player.rating) > 0)
        .map((player) => [String(player.jersey).trim(), Number(player.rating)]));
    return applyLineupRatings(lineups, side, ratings);
}, next);

module.exports = { applyLineupRatings, carryLineupRatings, ratingsFromBallot };
