import { normalizeLookupKey } from './squadPhotoLookup';
import type { LineupPlayer, MatchEvent, TeamLineup } from '../types';

export interface PlayerContribution {
    goals: number;
    assists: number;
}

/**
 * Counts goals and assists per player from match events. Own goals are left
 * out. When a team id is given and appears in the events, only that team's
 * events are counted.
 */
export const buildContributionMap = (
    events: MatchEvent[] | null | undefined,
    teamId?: string | number | null
): Map<string, PlayerContribution> => {
    const tally = new Map<string, PlayerContribution>();
    const bump = (name: string | undefined, key: keyof PlayerContribution) => {
        const lookup = normalizeLookupKey(name || '');
        if (!lookup) return;
        const current = tally.get(lookup) || { goals: 0, assists: 0 };
        tally.set(lookup, { ...current, [key]: current[key] + 1 });
    };
    const list = Array.isArray(events) ? events : [];
    // Manual lineups can carry another provider's team id; then match by name only.
    const filterByTeam = teamId != null && String(teamId) !== ''
        && list.some((event) => event?.team != null && String(event.team) === String(teamId));
    for (const event of list) {
        if (!event?.isGoal) continue;
        if (filterByTeam && event.team && String(event.team) !== String(teamId)) continue;
        if (!event.isOwnGoal) bump(event.player, 'goals');
        if (event.assist) bump(event.assist, 'assists');
    }
    return tally;
};

export const contributionFor = (
    map: Map<string, PlayerContribution>,
    player: Pick<LineupPlayer, 'name'>
): PlayerContribution | null => map.get(normalizeLookupKey(player.name)) || null;

export const formatRating = (rating: number | undefined): string | null => (
    typeof rating === 'number' && Number.isFinite(rating) && rating > 0 ? rating.toFixed(1).replace('.', ',') : null
);

export const ratingTone = (rating: number): string => (
    rating >= 8 ? 'bg-sky-500 text-white'
        : rating >= 7 ? 'bg-emerald-500 text-white'
            : rating >= 6.5 ? 'bg-lime-400 text-slate-950'
                : rating >= 6 ? 'bg-amber-400 text-slate-950'
                    : 'bg-rose-500 text-white'
);

export interface RatedPlayer {
    player: LineupPlayer;
    rating: number | null;
    contribution: PlayerContribution | null;
}

/** Players who played, best rated first; without ratings, goal and assist makers only. */
export const listPostMatchStandouts = (
    lineup: TeamLineup | null | undefined,
    events: MatchEvent[] | null | undefined,
    limit = 5
): RatedPlayer[] => {
    if (!lineup) return [];
    const contributions = buildContributionMap(events, lineup.teamId);
    const usedSubs = new Set(lineup.substitutions.map((sub) => normalizeLookupKey(sub.playerIn)));
    const players = [
        ...lineup.starters,
        ...lineup.bench.filter((player) => usedSubs.has(normalizeLookupKey(player.name)))
    ].map((player) => ({
        player,
        rating: typeof player.rating === 'number' && player.rating > 0 ? player.rating : null,
        contribution: contributionFor(contributions, player)
    }));
    const rated = players.filter((entry) => entry.rating != null);
    if (rated.length > 0) {
        return rated.sort((left, right) => (right.rating ?? 0) - (left.rating ?? 0)).slice(0, limit);
    }
    return players
        .filter((entry) => entry.contribution)
        .sort((left, right) => (right.contribution!.goals * 3 + right.contribution!.assists * 2)
            - (left.contribution!.goals * 3 + left.contribution!.assists * 2))
        .slice(0, limit);
};
