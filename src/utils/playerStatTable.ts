import { countCleanSheets, isEuropean, type PlayerProfileMatch } from './playerProfile';
import type { PlayerStat, PlayerStatDetail } from '../types';

export interface PlayerStatTable {
    columns: string[];
    rows: Array<{ label: string; values: string[] }>;
}

/** Saved share of the shots on target in percent, counted like the Kaleciler list. */
export const saveRate = ({ saves, conceded }: PlayerStatDetail): number | null => (
    saves + conceded > 0 ? saves / (saves + conceded) * 100 : null
);

/** League and Europe together; null when the source has no such numbers. */
export const sumDetails = (stat: PlayerStat | null): PlayerStatDetail | null => {
    const { leagueDetail: league, europaDetail: europe } = stat ?? {};
    if (!league || !europe) return league ?? europe ?? null;
    const keys = Object.keys(league) as Array<keyof PlayerStatDetail>;
    return Object.fromEntries(keys.map((key) => [key, league[key] + europe[key]])) as unknown as PlayerStatDetail;
};

/** Season numbers per competition: a goalkeeper's saves, or everyone else's shots and fouls. */
export const buildPlayerStatTable = (stat: PlayerStat | null, matches: PlayerProfileMatch[], goalkeeper: boolean): PlayerStatTable | null => {
    const columns = [
        { label: 'Süper Lig', detail: stat?.leagueDetail, matches: matches.filter((match) => match.competition === 'Süper Lig') },
        { label: 'Avrupa', detail: stat?.europaDetail, matches: matches.filter((match) => isEuropean(match.competition)) }
    ].flatMap(({ detail, ...column }) => (detail ? [{ ...column, detail }] : []));
    if (columns.length === 0) return null;

    const count = (label: string, key: keyof PlayerStatDetail) => ({ label, values: columns.map(({ detail }) => String(detail[key])) });
    const rows = goalkeeper
        ? [
            {
                label: 'Kurtarış yüzdesi',
                values: columns.map(({ detail }) => {
                    const rate = saveRate(detail);
                    return rate == null ? '-' : `%${Math.round(rate)}`;
                })
            },
            count('Kurtarış', 'saves'),
            count('Yediği gol', 'conceded'),
            { label: 'Gol yemediği maç', values: columns.map((column) => String(countCleanSheets(column.matches, column.detail.matches) ?? '-')) }
        ].filter(({ values }) => values.some((value) => value !== '-'))
        : [
            count('Şut', 'shots'),
            count('İsabetli şut', 'shotsOnTarget'),
            count('Kazandığı faul', 'foulsSuffered'),
            count('Yaptığı faul', 'foulsCommitted'),
            count('Ofsayt', 'offsides')
        ].filter(({ values }) => values.some((value) => value !== '0'));
    return rows.length > 0 ? { columns: columns.map(({ label }) => label), rows } : null;
};
