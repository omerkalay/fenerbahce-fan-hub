import { averageRating, countCleanSheets, summarizePlayingTime, type PlayerProfileMatch } from './playerProfile';
import { saveRate, sumDetails } from './playerStatTable';
import type { Player, PlayerStat } from '../types';

/** Five full matches: below this a rate per 90 minutes says little about a player. */
export const RATE_MIN_MINUTES = 450;
const RATING_MIN_MATCHES = 3;

export interface ComparisonInput {
    player: Player | null;
    stat: PlayerStat | null;
    matches: PlayerProfileMatch[];
    /** Null when the season data could not be loaded. */
    awards: number | null;
}

export interface ComparisonRow {
    label: string;
    /** Formatted values, left player first. */
    values: [string, string];
    leader: 0 | 1 | null;
}

export interface PlayerComparison {
    totals: ComparisonRow[];
    /** Goals and assists per 90 minutes; empty while either player lacks minutes. */
    rates: ComparisonRow[];
    /** Which players lack the minutes, left player first. */
    tooFewMinutes: [boolean, boolean];
}

interface Cell { value: number | null; digits?: number; prefix?: string; suffix?: string; ranked?: boolean }

const NONE = '-';

const summarize = ({ player, stat, matches, awards }: ComparisonInput) => {
    const { minutes, complete } = summarizePlayingTime(matches, stat).total;
    const known = matches.some((match) => match.competition !== 'Hazırlık');
    // ESPN counts matches, goals and assists in the league and Europe only, so the rest is measured on the same matches.
    const counted = matches.filter((match) => match.competition !== 'Hazırlık' && match.competition !== 'Türkiye Kupası');
    const allCounted = counted.length >= (stat?.appearances ?? 0);
    const countedMinutes = allCounted && counted.every((match) => match.minutes != null)
        ? counted.reduce((sum, match) => sum + (match.minutes ?? 0), 0)
        : 0;
    const enough = countedMinutes >= RATE_MIN_MINUTES;
    const rate = (count: number): Cell => ({ value: enough ? count * 90 / countedMinutes : null, digits: 2 });
    const rating = averageRating(matches);
    const detail = sumDetails(stat);
    return {
        goalkeeper: player?.position === 'G',
        enough,
        appearances: { value: stat?.appearances ?? 0 },
        starts: { value: known && allCounted ? counted.filter((match) => match.started).length : null },
        minutes: { value: known ? minutes : null, suffix: complete ? '' : '+' },
        goals: { value: stat?.goals ?? 0 },
        assists: { value: stat?.assists ?? 0 },
        cleanSheets: { value: countCleanSheets(counted, stat?.appearances ?? 0) },
        saveRate: { value: detail && saveRate(detail), prefix: '%' },
        saves: { value: detail?.saves ?? null },
        shots: { value: detail?.shots ?? null },
        shotsOnTarget: { value: detail?.shotsOnTarget ?? null },
        rating: { value: rating?.value ?? null, digits: 1, ranked: (rating?.count ?? 0) >= RATING_MIN_MATCHES },
        awards: { value: awards },
        goalRate: rate(stat?.goals ?? 0),
        assistRate: rate(stat?.assists ?? 0)
    };
};

const format = ({ value, digits = 0, prefix = '', suffix = '' }: Cell) => (value == null
    ? NONE
    : `${prefix}${value.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}${suffix}`);

const buildRow = (label: string, left: Cell, right: Cell): ComparisonRow => {
    const values: [string, string] = [format(left), format(right)];
    // Values that read the same are a tie, whatever the hidden decimals say.
    const comparable = left.value != null && right.value != null && values[0] !== values[1]
        && left.ranked !== false && right.ranked !== false;
    return { label, values, leader: comparable ? (left.value! > right.value! ? 0 : 1) : null };
};

/** Lines up two players of the same season. */
export const comparePlayers = (left: ComparisonInput, right: ComparisonInput): PlayerComparison => {
    const [a, b] = [summarize(left), summarize(right)];
    const goalkeepers = a.goalkeeper && b.goalkeeper;
    const totals = [
        buildRow('Maç', a.appearances, b.appearances),
        buildRow('İlk 11', a.starts, b.starts),
        buildRow('Dakika', a.minutes, b.minutes),
        ...(goalkeepers
            ? [
                buildRow('Kurtarış yüzdesi', a.saveRate, b.saveRate),
                buildRow('Kurtarış', a.saves, b.saves),
                buildRow('Gol yemediği maç', a.cleanSheets, b.cleanSheets)
            ]
            : [
                buildRow('Gol', a.goals, b.goals),
                buildRow('Asist', a.assists, b.assists),
                buildRow('Şut', a.shots, b.shots),
                buildRow('İsabetli şut', a.shotsOnTarget, b.shotsOnTarget)
            ]),
        buildRow('Puan ortalaması', a.rating, b.rating),
        buildRow('Maçın Oyuncusu', a.awards, b.awards)
    ].filter(({ values }) => values.some((value) => value !== NONE));
    return {
        totals,
        rates: a.enough && b.enough && !goalkeepers
            ? [buildRow('Gol', a.goalRate, b.goalRate), buildRow('Asist', a.assistRate, b.assistRate)]
            : [],
        tooFewMinutes: goalkeepers ? [false, false] : [!a.enough, !b.enough]
    };
};
