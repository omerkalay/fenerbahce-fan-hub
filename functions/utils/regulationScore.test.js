import { describe, expect, it } from 'vitest';
import { getRegulationScore } from './regulationScore.js';

const team = (id, score) => ({ team: { id }, score });
const goal = (id, displayValue, extra = {}) => ({ scoringPlay: true, shootout: false, team: { id }, clock: { displayValue }, ...extra });
const periods = (homeAway, ...goals) => ({ homeAway, linescores: goals.map((displayValue) => ({ displayValue: String(displayValue) })) });
const AET = { period: 4, type: { name: 'STATUS_FINAL_AET' } };
const PENALTIES = { period: 5, type: { name: 'STATUS_FINAL_PEN' } };

describe('getRegulationScore', () => {
    it('is the final score when the match ended in 90 minutes', () => {
        expect(getRegulationScore({ status: { period: 2, type: { name: 'STATUS_FULL_TIME' } }, home: team('436', '2'), away: team('1', '1') }))
            .toEqual({ home: 2, away: 1 });
    });

    it('leaves extra-time goals out and keeps stoppage-time ones', () => {
        // Fenerbahçe - Lille, 13 August 2024: 90'+1' and a 118' penalty.
        const lille = { status: AET, home: team('436', '1'), away: team('166', '1') };
        expect(getRegulationScore({ ...lille, summaryCompetitors: [periods('home', 0, 1, 0, 0), periods('away', 0, 0, 0, 1)] }))
            .toEqual({ home: 1, away: 0 });
        expect(getRegulationScore({ ...lille, details: [goal('436', "90'+1'"), goal('166', "118'")] })).toEqual({ home: 1, away: 0 });
        expect(getRegulationScore({ ...lille, away: team('166', '0'), details: [goal('436', "91'")] })).toEqual({ home: 0, away: 0 });
    });

    it('never counts the penalty shootout', () => {
        // Rangers - Fenerbahçe, 13 March 2025: 0-2, then 3-2 on penalties.
        const rangers = { status: PENALTIES, home: team('257', '0'), away: team('436', '2') };
        expect(getRegulationScore({ ...rangers, summaryCompetitors: [periods('home', 0, 0, 0, 0, 3), periods('away', 1, 1, 0, 0, 2)] }))
            .toEqual({ home: 0, away: 2 });
        expect(getRegulationScore({
            ...rangers,
            details: [goal('436', "45'"), goal('436', "73'"), goal('257', "120'", { shootout: true })]
        })).toEqual({ home: 0, away: 2 });
    });

    it('is unknown while neither source adds up to the score', () => {
        expect(getRegulationScore({
            status: AET,
            home: team('436', '2'),
            away: team('166', '1'),
            summaryCompetitors: [periods('home', 0, 1, 0, 0), periods('away', 0, 0, 0, 1)],
            details: [goal('436', "90'+1'"), goal('166', "118'")]
        })).toBeNull();
        expect(getRegulationScore({ status: AET, home: team('436', '1'), away: team('166', '1') })).toBeNull();
    });
});
