const ISTANBUL = 'Europe/Istanbul';

const readClock = (date: Date, timeZone?: string): string => new Intl.DateTimeFormat('en-GB', {
    timeZone, day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(date);

/** Whether a device shows Turkey's hour all year; leave `timeZone` out for this device. */
const isTurkeyClock = (timeZone?: string): boolean => {
    // Some countries share Turkey's hour in summer only, so both halves of the year count.
    const year = new Date().getUTCFullYear();
    return [0, 6].every((month) => {
        const date = new Date(Date.UTC(year, month, 15, 12));
        return readClock(date, timeZone) === readClock(date, ISTANBUL);
    });
};

/** The place whose time a device abroad shows, such as "Almanya saati"; null in Turkey, where nobody needs telling. */
export const describeClock = (timeZone?: string): string | null => {
    if (isTurkeyClock(timeZone)) return null;
    const place = new Intl.DateTimeFormat('tr-TR', { timeZone, timeZoneName: 'shortGeneric' })
        .formatToParts(new Date()).find((part) => part.type === 'timeZoneName')?.value;
    // Without a place name the browser falls back to an offset such as "GMT+4".
    return place?.endsWith(' Saati') ? place.replace(/ Saati$/, ' saati') : 'Yerel saat';
};

/** A single kickoff text, with the place after it abroad. */
export const withClock = (kickoff: string): string => [kickoff, describeClock()].filter(Boolean).join(' ');
