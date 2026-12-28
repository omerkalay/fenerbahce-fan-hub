import type { Player } from '../types';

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
