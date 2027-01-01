import { BACKEND_URL } from '../services/api/base';
import { isHalftimeDisplay } from './dashboardHelpers';
import type { MatchVenue } from './matchChances';
import type { LiveMatchData, LiveMatchTeam, MatchData } from '../types';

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

/** The line under the score of a running match; breaks and the shootout have no minute. */
export const describeLiveClock = ({ shootout, statusDetail, displayClock }: Pick<LiveMatchData, 'shootout' | 'statusDetail' | 'displayClock'>): string => {
    if (isHalftimeDisplay(statusDetail, displayClock)) return 'Devre Arası';
    if (shootout) return `Penaltılar ${shootout.home}-${shootout.away}`;
    if (statusDetail === 'Penalties') return 'Penaltılar';
    if (statusDetail === 'Extra Time Break') return 'Uzatma Arası';
    return displayClock || '';
};

const FENERBAHCE_ID = 3052;
const SUPER_CUP_ID = 505;
const TURKEY_CUP_ID = 96;

/** The id or, where SofaScore leaves it out, the name; the same rules as functions/utils/cupFixtures.js. */
const isTournament = (match: MatchData | null | undefined, id: number, name: RegExp): boolean => {
    const tournament: { name?: string; id?: number } | undefined = match?.tournament?.uniqueTournament ?? match?.tournament;
    const plainName = String(tournament?.name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').toLowerCase();
    return Number(tournament?.id) === id || name.test(plainName);
};

export const isSuperCup = (match: MatchData | null | undefined): boolean => (
    isTournament(match, SUPER_CUP_ID, /\b(tff super kupa|turkish super cup)\b/)
);

/** Türkiye Kupası and Süper Kupa, whose live score can stay away for a while and come back. */
export const isDomesticCup = (match: MatchData | null | undefined): boolean => (
    isSuperCup(match) || isTournament(match, TURKEY_CUP_ID, /\b(turkiye kupasi|turkish cup|turkey cup)\b/)
);

/** A match that goes on after a draw, or can. League and group rounds only have a number, knockout rounds a name. */
export const isKnockoutMatch = (match: MatchData): boolean => Boolean(match.roundInfo?.name);

/** Where Fenerbahçe play; Süper Kupa and every cup final are on neutral ground. */
export const findVenue = (match: MatchData): MatchVenue => {
    if (isSuperCup(match) || match.roundInfo?.name === 'Final') return 'neutral';
    return match.homeTeam.id === FENERBAHCE_ID ? 'home' : 'away';
};
