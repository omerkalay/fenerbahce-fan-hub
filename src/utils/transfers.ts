import type { SeasonState, Transfer, TransferCountries, TransferWindow, WindowDates } from '../types';
import { formatOnDay, toWindowDay, TURKEY } from './transferWindows';

export interface TransferPeriod {
    window: TransferWindow;
    seasonStartYear: number;
}

const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;
/** Türkiye's window of January 2027, for the time before the saved dates are read. */
const FIRST_KNOWN: WindowDates[] = [{ opens: '2027-01-01', closes: '2027-02-05' }];
/** How long a period lasts at most while its last day is not announced. No date is shown then. */
const USUAL_LAST_DAY: Record<TransferWindow, string> = { winter: '02-10', summer: '09-15' };

const toDay = (now: number) => {
    const date = new Date(now + ISTANBUL_OFFSET_MS);
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
};

/** The announced dates of a period, or null. Winter closes early in the year after the season's start. */
const findDates = ({ seasonStartYear, window }: TransferPeriod, countries: TransferCountries | null): WindowDates | null => (
    (countries?.[TURKEY] ?? FIRST_KNOWN).find(({ closes }) => {
        const [year, month] = closes.split('-').map(Number);
        return window === 'winter' ? year === seasonStartYear + 1 && month < 5 : year === seasonStartYear && month > 5;
    }) ?? null
);

/**
 * The transfer period the home screen follows today, or null between two of them.
 * Summer starts as soon as the last match is played, so it runs over the change
 * of season on 1 July until the window closes in September.
 */
export const findOpenPeriod = (now: number, seasonState: SeasonState, countries: TransferCountries | null = null): TransferPeriod | null => {
    const { year, month } = toDay(now);
    const isBeforeEnd = (period: TransferPeriod) => (
        toWindowDay(now) <= (findDates(period, countries)?.closes ?? `${year}-${USUAL_LAST_DAY[period.window]}`)
    );
    const winter: TransferPeriod = { window: 'winter', seasonStartYear: year - 1 };
    if (isBeforeEnd(winter)) return winter;
    const summer: TransferPeriod = { window: 'summer', seasonStartYear: year };
    const hasStarted = month >= 6 || (month === 5 && seasonState === 'offseason');
    return hasStarted && isBeforeEnd(summer) ? summer : null;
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

/** The line under the title while the home screen follows a period. */
export const describePeriod = (period: TransferPeriod, now: number, countries: TransferCountries | null = null): string => {
    const dates = findDates(period, countries);
    if (!dates) return period.window === 'winter' ? 'Ara transfer dönemi' : 'Yaz transfer dönemi';
    return toWindowDay(now) < dates.opens ? `Dönem ${formatOnDay(dates.opens)} açılıyor` : `Dönem ${formatOnDay(dates.closes)} kapanıyor`;
};
