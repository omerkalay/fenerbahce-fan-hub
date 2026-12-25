import type { MatchData, Player, PlayerStatusEntry } from '../types';

export type UnavailableStatus = 'injured' | 'suspended' | 'doubtful';

export type UnavailableEntry = PlayerStatusEntry & { status: UnavailableStatus };

export type AvailabilityMap = Map<string, UnavailableEntry>;

export const isUnavailable = (entry: PlayerStatusEntry): entry is UnavailableEntry => (
    entry.status === 'injured' || entry.status === 'suspended' || entry.status === 'doubtful'
);

/** The card behind a ban, read from its note; null when the note names neither ("Disiplin cezası"). */
export const getBanCard = (detail: string | undefined): 'red' | 'yellow' | null => {
    if (/k[ıi]rm[ıi]z[ıi]/i.test(detail ?? '')) return 'red';
    return /sar[ıi]/i.test(detail ?? '') ? 'yellow' : null;
};

const nameKey = (name: string) => name.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');

/** Indexes the published injury and suspension list by squad player id and by name. */
export const buildAvailabilityMap = (entries: PlayerStatusEntry[]): AvailabilityMap => {
    const map: AvailabilityMap = new Map();
    entries.filter(isUnavailable).forEach((entry) => {
        map.set(`name:${nameKey(entry.name)}`, entry);
        if (entry.source === 'squad' && entry.playerId) map.set(`id:${entry.playerId}`, entry);
    });
    return map;
};

export const getAvailability = (map: AvailabilityMap | undefined, player: Player) => (
    map?.get(`id:${player.id}`) ?? map?.get(`name:${nameKey(player.name)}`) ?? null
);

/** League bans do not apply to European nights. */
export const isLeagueMatch = (match: MatchData | null): boolean => (
    /s[uü]per lig/i.test(String(match?.tournament?.uniqueTournament?.name ?? match?.tournament?.name ?? ''))
);
