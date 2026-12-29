import type { SeasonState, Transfer, TransferWindow } from '../types';

export interface TransferPeriod {
    window: TransferWindow;
    seasonStartYear: number;
}

const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;
/** Last days announced by the TFF. Other years use the usual ones and show no date. */
const LAST_DAYS: Record<string, { month: number; day: number }> = {
    '2026-winter': { month: 2, day: 5 }
};
const USUAL_LAST_DAY: Record<TransferWindow, { month: number; day: number }> = {
    winter: { month: 2, day: 10 },
    summer: { month: 9, day: 15 }
};

const toDay = (now: number) => {
    const date = new Date(now + ISTANBUL_OFFSET_MS);
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
};

const isUpTo = (left: { month: number; day: number }, right: { month: number; day: number }) => (
    left.month < right.month || (left.month === right.month && left.day <= right.day)
);

export const getAnnouncedLastDay = ({ seasonStartYear, window }: TransferPeriod) => LAST_DAYS[`${seasonStartYear}-${window}`] ?? null;

/**
 * The transfer period the home screen follows today, or null between two of them.
 * Summer starts as soon as the last match is played, so it runs over the change
 * of season on 1 July until the window closes in September.
 */
export const findOpenPeriod = (now: number, seasonState: SeasonState): TransferPeriod | null => {
    const today = toDay(now);
    const winter: TransferPeriod = { window: 'winter', seasonStartYear: today.year - 1 };
    if (isUpTo(today, getAnnouncedLastDay(winter) ?? USUAL_LAST_DAY.winter)) return winter;
    const summer: TransferPeriod = { window: 'summer', seasonStartYear: today.year };
    const hasStarted = today.month >= 6 || (today.month === 5 && seasonState === 'offseason');
    return hasStarted && isUpTo(today, getAnnouncedLastDay(summer) ?? USUAL_LAST_DAY.summer) ? summer : null;
};

/** The season whose transfers are the latest: the summer before it belongs to it. */
export const getTransferSeason = (now: number): number => {
    const { year, month, day } = toDay(now);
    return month > 5 || (month === 5 && day >= 15) ? year : year - 1;
};

export const listSeasonTransfers = (moves: Record<string, Transfer> | null, seasonStartYear: number): Transfer[] => (
    Object.values(moves ?? {})
        .filter((transfer) => transfer?.name && transfer.seasonStartYear === seasonStartYear)
        .sort((left, right) => (right.at ?? 0) - (left.at ?? 0) || left.name.localeCompare(right.name, 'tr'))
);

const MONTHS_LOCATIVE: Record<number, string> = { 2: 'Şubat’ta', 9: 'Eylül’de' };

/** The line under the title while the window is open. */
export const describePeriod = (period: TransferPeriod): string => {
    const lastDay = getAnnouncedLastDay(period);
    if (lastDay && MONTHS_LOCATIVE[lastDay.month]) return `Dönem ${lastDay.day} ${MONTHS_LOCATIVE[lastDay.month]} kapanıyor`;
    return period.window === 'winter' ? 'Ara transfer dönemi' : 'Yaz transfer dönemi';
};
