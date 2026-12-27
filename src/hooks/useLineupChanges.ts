import { useEffect, useState } from 'react';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { fetchMatchSummary } from '../services/api';
import type { TeamLineup } from '../types';
import { normalizeMatchLineups } from '../utils/lineupData';
import { compareStarters, findPreviousLineupMatch, type LineupChanges } from '../utils/lineupChanges';
import { loadFixtureList } from './useFixtureData';

export interface PreviousLineup {
    opponentName: string;
    date: string;
    lineup: TeamLineup;
}

/** Fenerbahçe's lineup in the latest official match before the given time. */
export const loadPreviousLineup = async (beforeMs: number, seasonStartYear: number, useSnapshot: boolean): Promise<PreviousLineup | null> => {
    const fixtures = await loadFixtureList(seasonStartYear, useSnapshot, false);
    const match = findPreviousLineupMatch(fixtures?.matches ?? [], beforeMs);
    if (!match) return null;
    const summary = await fetchMatchSummary(match.id);
    const lineup = normalizeMatchLineups(summary?.lineups)[match.isFbHome ? 'home' : 'away'];
    return lineup && { opponentName: match.opponentTeam.name, date: match.date, lineup };
};

/** Who came into and left Fenerbahçe's eleven since the last match; null until it is known. */
export function useLineupChanges(
    lineup: TeamLineup | null | undefined,
    kickoffMs: number | null,
    seasonStartYear: number,
): LineupChanges | null {
    const { modes } = useDataSource();
    const [previous, setPrevious] = useState<PreviousLineup & { kickoffMs: number } | null>(null);
    const hasLineup = Boolean(lineup);

    useEffect(() => {
        if (!hasLineup || !kickoffMs) return;
        let active = true;

        const load = async () => {
            const last = await loadPreviousLineup(kickoffMs, seasonStartYear, modes.fixtures === 'cache');
            if (active && last) setPrevious({ kickoffMs, ...last });
        };
        load().catch((error) => console.error('Previous lineup could not be loaded:', error));

        return () => { active = false; };
    }, [hasLineup, kickoffMs, modes.fixtures, seasonStartYear]);

    if (!lineup || previous?.kickoffMs !== kickoffMs) return null;
    const changes = compareStarters(lineup.starters, previous.lineup.starters);
    return changes && { opponentName: previous.opponentName, date: previous.date, ...changes };
}
