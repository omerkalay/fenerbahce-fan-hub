import type { UefaBracketTie, UefaJourneyMatch } from '../types';

export const FENERBAHCE_ESPN_ID = '436';

export const isFenerbahce = (teamId: string | null | undefined): boolean => String(teamId) === FENERBAHCE_ESPN_ID;

export const hasFenerbahce = (tie: UefaBracketTie | null): boolean => (
    Boolean(tie?.teams.some((team) => isFenerbahce(team.id)))
);

export const parseUefaDate = (date: string | null | undefined): Date | null => {
    if (!date) return null;
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/** Penalty score written from the first team's side, or null when the tie had no shootout. */
export const shootoutScore = (legs: UefaJourneyMatch[], teamId: string, opponentId: string): string | null => {
    for (const leg of legs) {
        const teams = [leg.homeTeam, leg.awayTeam];
        const own = teams.find((team) => String(team.id) === String(teamId))?.shootoutScore;
        const other = teams.find((team) => String(team.id) === String(opponentId))?.shootoutScore;
        if (own != null && other != null) return `${own}-${other}`;
    }
    return null;
};
