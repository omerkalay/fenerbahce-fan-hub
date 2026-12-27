const ISTANBUL = 'Europe/Istanbul';

const readClock = (date: Date, timeZone?: string): string => new Intl.DateTimeFormat('en-GB', {
    timeZone, day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(date);

/** Whether a device shows Turkey's hour all year; leave `timeZone` out for this device. */
export const isTurkeyClock = (timeZone?: string): boolean => {
    // Some countries share Turkey's hour in summer only, so both halves of the year count.
    const year = new Date().getUTCFullYear();
    return [0, 6].every((month) => {
        const date = new Date(Date.UTC(year, month, 15, 12));
        return readClock(date, timeZone) === readClock(date, ISTANBUL);
    });
};

/** Whose time the kickoffs on screen are in: "TSİ", or the device's own place such as "Almanya saati". */
export const describeClock = (timeZone?: string): string => {
    if (isTurkeyClock(timeZone)) return 'TSİ';
    const place = new Intl.DateTimeFormat('tr-TR', { timeZone, timeZoneName: 'shortGeneric' })
        .formatToParts(new Date()).find((part) => part.type === 'timeZoneName')?.value;
    // Without a place name the browser falls back to an offset such as "GMT+4".
    return place?.endsWith(' Saati') ? place.replace(/ Saati$/, ' saati') : 'Yerel saat';
};
