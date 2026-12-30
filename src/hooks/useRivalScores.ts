import { useMemo } from 'react';
import { describePlace, isRecentMatch, pickRivalMatches, type PlaceText } from '../utils/liveTable';
import type { LiveLeagueMatch, LiveStandings } from '../types';
import { useLiveTable, useTodaysMatches } from './useLiveTable';
import { useStandings } from './useStandings';

export interface RivalScoresState {
    /** Every league match of today, rivals or not. */
    today: LiveLeagueMatch[];
    matches: LiveLeagueMatch[];
    /** What the scores do to our place; null while the season's matches are missing. */
    place: PlaceText | null;
    /** The Süper Lig table during any of its matches, with or without a rival. */
    standings: LiveStandings | null;
}

export const useRivalScores = (seasonStartYear: number, enabled = true): RivalScoresState => {
    const today = useTodaysMatches('tur.1', enabled);
    const { rows } = useStandings('superlig', seasonStartYear, today.some((match) => isRecentMatch(match)));
    const { table, standings } = useLiveTable('tur.1', seasonStartYear, today, rows);

    return useMemo(() => ({
        today,
        matches: pickRivalMatches(today),
        place: table ? describePlace(table, standings?.live === true) : null,
        standings
    }), [standings, table, today]);
};
