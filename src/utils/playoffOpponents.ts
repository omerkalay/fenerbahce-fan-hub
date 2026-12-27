import type { StandingsRow, StandingsTeam } from '../types';
import { isFenerbahce } from './uefaTies';

export interface PlayoffPair {
    /** The better place of the two, such as 17 for 17-18. */
    place: number;
    /** Chance of finishing in one of the two places. */
    chance: number;
    isCurrent: boolean;
    opponents: StandingsTeam[];
}

const FIRST_PLACES = [9, 11, 13, 15, 17, 19, 21, 23];
const LAST_PLACE = 24;

/**
 * UEFA draws 9-10 against 23-24, 11-12 against 21-22, 13-14 against 19-20 and
 * 15-16 against 17-18. The other clubs keep today's order around Fenerbahçe.
 */
export const listPlayoffPairs = (rows: StandingsRow[], places: number[]): PlayoffPair[] => {
    const sorted = [...rows].sort((left, right) => left.rank - right.rank);
    const ownIndex = sorted.findIndex((row) => isFenerbahce(row.team.id));
    if (ownIndex < 0 || sorted.length < LAST_PLACE) return [];

    const others = sorted.filter((_, index) => index !== ownIndex).map((row) => row.team);
    const teamAt = (rank: number, ownPlace: number) => others[rank > ownPlace ? rank - 2 : rank - 1];
    return FIRST_PLACES.map((place) => {
        const rival = 32 - place;
        return {
            place,
            chance: places[place - 1] + places[place],
            isCurrent: ownIndex + 1 === place || ownIndex === place,
            opponents: [teamAt(rival, place), teamAt(rival + 1, place)]
        };
    }).filter(({ chance }) => chance > 0);
};
