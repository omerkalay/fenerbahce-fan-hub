import { describe, expect, it } from 'vitest';
import type { PlayerStat, PlayerStatDetail } from '../types';
import type { PlayerProfileMatch } from './playerProfile';
import { buildPlayerStatTable, sumDetails } from './playerStatTable';

const detail = (values: Partial<PlayerStatDetail>): PlayerStatDetail => ({
    matches: 2, shots: 0, shotsOnTarget: 0, foulsCommitted: 0, foulsSuffered: 0, offsides: 0, saves: 0, conceded: 0, ...values
});
const stat = (values: Partial<PlayerStat>): PlayerStat => ({
    playerId: '1', name: 'A', goals: 0, assists: 0, appearances: 4, leagueGoals: 0, leagueAssists: 0, europaGoals: 0, europaAssists: 0, ...values
});
const match = (competition: PlayerProfileMatch['competition'], conceded: string, out: number | null = null) => ({
    competition, started: true, out, score: { fenerbahce: '1', opponent: conceded }
}) as PlayerProfileMatch;

describe('buildPlayerStatTable', () => {
    it('shows a goalkeeper the save rate per competition and hides clean sheets while a match is missing', () => {
        const table = buildPlayerStatTable(
            stat({ leagueDetail: detail({ saves: 58, conceded: 13 }), europaDetail: detail({ saves: 28, conceded: 15 }) }),
            [match('Süper Lig', '0'), match('Süper Lig', '0', 60), match('Şampiyonlar Ligi', '0'), match('Türkiye Kupası', '0')],
            true
        );
        expect(table).toEqual({
            columns: ['Süper Lig', 'Avrupa'],
            rows: [
                { label: 'Kurtarış yüzdesi', values: ['%82', '%65'] },
                { label: 'Kurtarış', values: ['58', '28'] },
                { label: 'Yediği gol', values: ['13', '15'] },
                { label: 'Gol yemediği maç', values: ['1', '-'] }
            ]
        });
    });

    it('shows shots and fouls to the others without all-zero rows or competitions not played', () => {
        expect(buildPlayerStatTable(stat({ leagueDetail: detail({ shots: 5, shotsOnTarget: 2, foulsCommitted: 1 }) }), [], false)).toEqual({
            columns: ['Süper Lig'],
            rows: [{ label: 'Şut', values: ['5'] }, { label: 'İsabetli şut', values: ['2'] }, { label: 'Yaptığı faul', values: ['1'] }]
        });
    });

    it('shows nothing when the source has no such numbers', () => {
        expect(buildPlayerStatTable(stat({}), [], true)).toBeNull();
        expect(sumDetails(stat({}))).toBeNull();
    });
});
