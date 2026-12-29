import { BACKEND_URL } from '../services/api/base';
import type { LiveMatchData, LiveMatchTeam } from '../types';

const SOFASCORE_ID = /^sofascore-(\d+)$/;

/** The team's ESPN id for club and player cards; null for a cup opponent that only SofaScore lists. */
export const espnIdOf = (id: string | number | null | undefined): string | number | null => (
    id == null || SOFASCORE_ID.test(String(id)) ? null : id
);

export const liveTeamLogo = (team: LiveMatchTeam | undefined): string | null => {
    const sofascoreId = String(team?.id ?? '').match(SOFASCORE_ID)?.[1];
    return team?.logo || (sofascoreId ? `${BACKEND_URL}/team-image/${sofascoreId}` : null);
};

/** "Maç Sonu", with the shootout when there was one. */
export const describeFullTime = ({ shootout }: Pick<LiveMatchData, 'shootout'>): string => (
    shootout ? `Penaltılar ${shootout.home}-${shootout.away}` : 'Maç Sonu'
);
