import type { StandingsRow } from '../types';

export const isFenerbahceRow = (row: StandingsRow): boolean => row.team.name.toLowerCase().includes('fener');

/** The rows right around Fenerbahçe; at either end of the table the window shifts to stay full. */
export const rowsAroundFenerbahce = (rows: StandingsRow[], size = 5): StandingsRow[] => {
    const sorted = [...rows].sort((left, right) => left.rank - right.rank);
    const index = sorted.findIndex(isFenerbahceRow);
    if (index < 0) return [];
    const start = Math.max(0, Math.min(index - Math.floor(size / 2), sorted.length - size));
    return sorted.slice(start, start + size);
};
