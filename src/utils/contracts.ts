import type { Player } from '../types';

/** A contract that runs out by the end of July ends with the season. */
const SEASON_END_MONTH = 7;

export interface ContractPlayer extends Player {
    contractUntil: number;
}

/** Today's players by the end of their contract, the first to run out on top. */
export const listContracts = (directory: Player[], seasonStartYear: number, now = Date.now()) => {
    const players = directory
        .filter((player): player is ContractPlayer => !player.former && Number(player.contractUntil) > now)
        .sort((a, b) => a.contractUntil - b.contractUntil || (Number(b.marketValue) || 0) - (Number(a.marketValue) || 0));
    const seasonEnd = Date.UTC(seasonStartYear + 1, SEASON_END_MONTH, 1);
    return { players, ending: players.filter((player) => player.contractUntil < seasonEnd) };
};

const monthFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', month: 'long', year: 'numeric' });

export const formatContractEnd = (time: number): string => monthFormat.format(new Date(time));

/** A player may agree with another club in the last six months of a contract. */
export const canTalkToOthers = (seasonStartYear: number, now = Date.now()): boolean => now >= Date.UTC(seasonStartYear + 1, 0, 1) - 3 * 60 * 60 * 1000;
