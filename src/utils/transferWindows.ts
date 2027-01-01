import type { TransferCountries, WindowDates } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;
const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;
export const TURKEY = 'TUR';
/** Windows that close within this many days of Türkiye's belong to the same summer or winter. */
const SAME_PERIOD_DAYS = 60;
/** How long before Türkiye's window opens the list is already there. */
const SHOWN_BEFORE_DAYS = 45;

/** FIFA's codes, as the server saves them, with the name and ESPN's flag. */
const COUNTRIES: Record<string, { name: string; flag: string }> = {
    TUR: { name: 'Türkiye', flag: 'tur' },
    KSA: { name: 'Suudi Arabistan', flag: 'ksa' },
    QAT: { name: 'Katar', flag: 'qat' },
    ENG: { name: 'İngiltere', flag: 'eng' },
    ESP: { name: 'İspanya', flag: 'esp' },
    ITA: { name: 'İtalya', flag: 'ita' },
    GER: { name: 'Almanya', flag: 'ger' },
    FRA: { name: 'Fransa', flag: 'fra' },
    NED: { name: 'Hollanda', flag: 'ned' },
    POR: { name: 'Portekiz', flag: 'por' },
    RUS: { name: 'Rusya', flag: 'rus' },
    BRA: { name: 'Brezilya', flag: 'bra' },
    USA: { name: 'ABD', flag: 'usa' }
};

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const MONTHS_LOCATIVE = [
    'Ocak’ta', 'Şubat’ta', 'Mart’ta', 'Nisan’da', 'Mayıs’ta', 'Haziran’da',
    'Temmuz’da', 'Ağustos’ta', 'Eylül’de', 'Ekim’de', 'Kasım’da', 'Aralık’ta'
];

const inMonth = (day: string, months: string[]) => `${Number(day.slice(8))} ${months[Number(day.slice(5, 7)) - 1]}`;
/** "5 Şubat’ta" */
export const formatOnDay = (day: string): string => inMonth(day, MONTHS_LOCATIVE);
/** Today in Türkiye, written like the saved dates. */
export const toWindowDay = (now: number): string => new Date(now + ISTANBUL_OFFSET_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

export interface ClosingDay {
    code: string;
    name: string;
    flagUrl: string;
    /** "5 Şubat" */
    day: string;
    note: string;
    isClosed: boolean;
}

export interface ClosingDays {
    turkey: ClosingDay;
    groups: Array<{ title: string; rows: ClosingDay[] }>;
}

const describe = ({ opens, closes }: WindowDates, today: string) => {
    if (today > closes) return 'Kapandı';
    if (today === closes) return 'Bugün kapanıyor';
    return today < opens ? `${formatOnDay(opens)} açılıyor` : `${daysBetween(today, closes)} gün kaldı`;
};

/**
 * When the other leagues close, seen from Türkiye's window of this summer or
 * winter. Null while there is none nearby or its dates are not announced.
 */
export const listClosingDays = (countries: TransferCountries | null, now: number): ClosingDays | null => {
    const today = toWindowDay(now);
    const near = (own: WindowDates) => Object.entries(countries ?? {}).flatMap(([code, windows]) => {
        const distance = ({ closes }: WindowDates) => Math.abs(daysBetween(own.closes, closes));
        const nearest = [...windows].sort((left, right) => distance(left) - distance(right))[0];
        return COUNTRIES[code] && code !== TURKEY && nearest && distance(nearest) <= SAME_PERIOD_DAYS ? [{ code, ...nearest }] : [];
    });
    const toRow = ({ code, ...dates }: WindowDates & { code: string }): ClosingDay => ({
        code,
        name: COUNTRIES[code].name,
        flagUrl: `https://a.espncdn.com/i/teamlogos/countries/500/${COUNTRIES[code].flag}.png`,
        day: inMonth(dates.closes, MONTHS),
        note: describe(dates, today),
        isClosed: today > dates.closes
    });

    for (const own of countries?.[TURKEY] ?? []) {
        const others = near(own).sort((left, right) => left.closes.localeCompare(right.closes) || COUNTRIES[left.code].name.localeCompare(COUNTRIES[right.code].name, 'tr'));
        const isOver = [own, ...others].every(({ closes }) => closes < today);
        if (others.length === 0 || isOver || daysBetween(today, own.opens) > SHOWN_BEFORE_DAYS) continue;
        return {
            turkey: toRow({ code: TURKEY, ...own }),
            groups: [
                { title: 'Bizden sonra kapananlar', rows: others.filter(({ closes }) => closes > own.closes).map(toRow) },
                { title: 'Bizimle aynı gün kapananlar', rows: others.filter(({ closes }) => closes === own.closes).map(toRow) },
                { title: 'Bizden önce kapananlar', rows: others.filter(({ closes }) => closes < own.closes).map(toRow) }
            ].filter(({ rows }) => rows.length > 0)
        };
    }
    return null;
};
