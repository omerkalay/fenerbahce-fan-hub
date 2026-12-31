import type { MatchRecord, OpponentRecord } from '../types';
import { RIVAL_TEAM_IDS } from './liveTable';
import { localizeTeamName } from './localize';
import { foldName } from './playerIdentity';

export const countMatches = ({ won, drawn, lost }: MatchRecord): number => won + drawn + lost;

export const totalRecord = ({ home, away }: OpponentRecord): MatchRecord => ({
    won: home.won + away.won,
    drawn: home.drawn + away.drawn,
    lost: home.lost + away.lost
});

/** Galatasaray, Beşiktaş and Trabzonspor first, then the clubs we met most often. */
export const sortOpponents = (clubs: OpponentRecord[]): OpponentRecord[] => {
    const rivalRank = ({ id }: OpponentRecord) => (RIVAL_TEAM_IDS.includes(id) ? RIVAL_TEAM_IDS.indexOf(id) : RIVAL_TEAM_IDS.length);
    return [...clubs].sort((left, right) => (
        rivalRank(left) - rivalRank(right)
        || countMatches(totalRecord(right)) - countMatches(totalRecord(left))
        || localizeTeamName(left.name).localeCompare(localizeTeamName(right.name), 'tr')
    ));
};

export const matchesClubSearch = ({ name }: OpponentRecord, search: string): boolean => (
    foldName(localizeTeamName(name)).includes(foldName(search.trim()))
);
