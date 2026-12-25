import { useEffect, useState } from 'react';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { fetchMatchSummary } from '../services/api';
import type { TeamLineup } from '../types';
import { normalizeMatchLineups } from '../utils/lineupData';
import { compareStarters, findPreviousLineupMatch, type LineupChanges } from '../utils/lineupChanges';
import { loadFixtureList } from './useFixtureData';

/** Who came into and left Fenerbahçe's eleven since the last match; null until it is known. */
export function useLineupChanges(
    lineup: TeamLineup | null | undefined,
    kickoffMs: number | null,
    seasonStartYear: number,
): LineupChanges | null {
    const { modes } = useDataSource();
    const [previous, setPrevious] = useState<{ kickoffMs: number; opponentName: string; date: string; starters: TeamLineup['starters'] } | null>(null);
    const hasLineup = Boolean(lineup);

    useEffect(() => {
        if (!hasLineup || !kickoffMs) return;
        let active = true;

        const load = async () => {
            const fixtures = await loadFixtureList(seasonStartYear, modes.fixtures === 'cache', false);
            const match = findPreviousLineupMatch(fixtures?.matches ?? [], kickoffMs);
            if (!active || !match) return;
            const summary = await fetchMatchSummary(match.id);
            const starters = normalizeMatchLineups(summary?.lineups)[match.isFbHome ? 'home' : 'away']?.starters;
            if (active && starters) {
                setPrevious({ kickoffMs, opponentName: match.opponentTeam.name, date: match.date, starters });
            }
        };
        load().catch((error) => console.error('Previous lineup could not be loaded:', error));

        return () => { active = false; };
    }, [hasLineup, kickoffMs, modes.fixtures, seasonStartYear]);

    if (!lineup || previous?.kickoffMs !== kickoffMs) return null;
    const changes = compareStarters(lineup.starters, previous.starters);
    return changes && { opponentName: previous.opponentName, date: previous.date, ...changes };
}
