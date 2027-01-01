import { useEffect, useState } from 'react';
import { toWindowDay } from '../utils/transferWindows';

const DAY_MS = 24 * 60 * 60 * 1000;
const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;

/** The current time, renewed when a new day starts in Türkiye, also after the phone has slept through midnight. */
export const useTurkishDay = (): number => {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const renew = () => setNow((shown) => (toWindowDay(shown) === toWindowDay(Date.now()) ? shown : Date.now()));
        const untilMidnight = DAY_MS - ((Date.now() + ISTANBUL_OFFSET_MS) % DAY_MS);
        const timer = setTimeout(renew, untilMidnight + 50);
        document.addEventListener('visibilitychange', renew);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', renew);
        };
    }, [now]);

    return now;
};
