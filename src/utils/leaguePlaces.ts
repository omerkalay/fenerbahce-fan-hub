import { FENERBAHCE_ESPN_ID } from './uefaTies';
import type { LeagueTeamTotals } from '../types';

interface PlaceKind {
    id: string;
    label: string;
    valueOf: (totals: LeagueTeamTotals) => number;
    isPercent?: boolean;
    isLowBest?: boolean;
}

export interface LeaguePlace {
    id: string;
    label: string;
    place: number;
    /** Every club, the best first. */
    clubs: Array<{ teamId: string; place: number; text: string }>;
}

/** Before this many matches a place says too little. */
const MIN_MATCHES = 3;

const KINDS: PlaceKind[] = [
    { id: 'passing', label: 'Pas isabeti', valueOf: ({ accuratePasses, passes }) => (accuratePasses / passes) * 100, isPercent: true },
    { id: 'goals', label: 'Attığı gol', valueOf: ({ goals }) => goals },
    { id: 'shots', label: 'Çektiği şut', valueOf: ({ shots }) => shots },
    { id: 'onTarget', label: 'İsabetli şut', valueOf: ({ shotsOnTarget }) => shotsOnTarget },
    { id: 'possession', label: 'Topla oynama', valueOf: ({ possession, matches }) => possession / matches, isPercent: true },
    { id: 'corners', label: 'Korner', valueOf: ({ corners }) => corners },
    { id: 'conceded', label: 'Yediği gol', valueOf: ({ conceded }) => conceded, isLowBest: true },
    { id: 'shotsAgainst', label: 'Rakibin şutu', valueOf: ({ shotsAgainst }) => shotsAgainst, isLowBest: true }
];

const formatValue = (value: number, isPercent = false): string => (isPercent
    ? `%${value.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
    : String(value));

/** Where Fenerbahçe stands among the league's clubs in each statistic, our best place first. */
export const rankLeaguePlaces = (totals: Record<string, LeagueTeamTotals> = {}): LeaguePlace[] => {
    if (!((totals[FENERBAHCE_ESPN_ID]?.matches ?? 0) >= MIN_MATCHES)) return [];
    return KINDS.map(({ id, label, valueOf, isPercent, isLowBest }) => {
        const sorted = Object.entries(totals)
            .map(([teamId, team]) => ({ teamId, value: valueOf(team) }))
            .sort((a, b) => (isLowBest ? a.value - b.value : b.value - a.value));
        const clubs = sorted.map(({ teamId, value }) => ({
            teamId,
            place: sorted.findIndex((club) => club.value === value) + 1,
            text: formatValue(value, isPercent)
        }));
        return { id, label, clubs, place: clubs.find(({ teamId }) => teamId === FENERBAHCE_ESPN_ID)!.place };
    }).sort((a, b) => a.place - b.place);
};
