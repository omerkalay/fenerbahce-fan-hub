export interface PlayerBirthday {
    id: number;
    name: string;
    /** YYYY-MM-DD */
    date: string;
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' });

const isLeapYear = (year: number) => new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;

/** Who turns how old today, by the date in Turkey. */
export const listTodaysBirthdays = (birthdays: PlayerBirthday[], now = Date.now()) => {
    const today = dayFormat.format(now);
    const year = Number(today.slice(0, 4));
    return birthdays.flatMap(({ date, ...player }) => {
        const day = date.slice(5) === '02-29' && !isLeapYear(year) ? '02-28' : date.slice(5);
        return day === today.slice(5) ? [{ ...player, age: year - Number(date.slice(0, 4)) }] : [];
    });
};
