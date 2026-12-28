import type { Player, SquadValues, ValuedPlayer } from '../types';

const MILLION = 1_000_000;

/** "18,6 milyon €" or "825 bin €". */
export const formatMarketValue = (euros: number): string => {
    const inThousands = Math.round(euros / 1000);
    if (inThousands < 1000) return `${inThousands.toLocaleString('tr-TR')} bin €`;
    return `${(euros / MILLION).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} milyon €`;
};

const valueOf = (player: Player): number => Number(player.marketValue) || 0;

/** Today's players with a known value, the most valuable first, and what they add up to. */
export const summarizeSquadValue = (directory: Player[]) => {
    const players = directory
        .filter((player) => !player.former && valueOf(player) > 0)
        .sort((a, b) => valueOf(b) - valueOf(a));
    return { players, total: players.reduce((sum, player) => sum + valueOf(player), 0) };
};

/** Clubs that may miss before a ranking would say something wrong. */
const MISSING_CLUBS_ALLOWED = 2;

/** The league's clubs by squad value; empty until nearly all of them are known. */
export const rankLeagueClubs = (values: SquadValues | null) => {
    const teamIds = Array.isArray(values?.leagueTeamIds) ? values.leagueTeamIds : [];
    const clubs = teamIds.flatMap((teamId) => {
        const club = values?.clubs?.[teamId];
        return club && Number(club.total) > 0 ? [{ ...club, teamId }] : [];
    });
    if (clubs.length === 0 || clubs.length < teamIds.length - MISSING_CLUBS_ALLOWED) return [];
    return clubs.sort((a, b) => b.total - a.total);
};

/** The league's most valuable players. After a transfer the club that listed the player last counts. */
export const rankLeaguePlayers = (values: SquadValues | null) => {
    const newest = new Map<string, ValuedPlayer & { teamId: string; teamName: string; updatedAt: number }>();
    for (const { teamId, name: teamName, updatedAt, players } of rankLeagueClubs(values)) {
        for (const player of players ?? []) {
            const known = newest.get(player.id);
            if (!known || known.updatedAt < updatedAt) newest.set(player.id, { ...player, teamId, teamName, updatedAt });
        }
    }
    const players = [...newest.values()].sort((a, b) => b.value - a.value);
    // Players of the same value share their place.
    return players.map((player) => ({ ...player, place: players.findIndex(({ value }) => value === player.value) + 1 }));
};
