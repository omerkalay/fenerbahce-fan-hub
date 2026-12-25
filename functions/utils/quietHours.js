const { ISTANBUL_TIMEZONE } = require('../config');

/** News that can wait goes out from this hour on. */
const MORNING_HOUR = 9;

/** Whether it is between `fromHour` in the evening and the morning in Istanbul. */
const isQuietTime = (now, fromHour = 24) => {
    const hour = Number(new Intl.DateTimeFormat('en-GB', {
        timeZone: ISTANBUL_TIMEZONE,
        hour: '2-digit',
        hourCycle: 'h23'
    }).format(new Date(now)));
    return hour < MORNING_HOUR || hour >= fromHour;
};

module.exports = { isQuietTime };
