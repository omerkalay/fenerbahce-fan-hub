import type { EspnFixtureMatch } from '../types';
import { localizeVenueName } from './localize';

/** The stadium as fans know it; ESPN still has older names for the home ground. */
export const matchVenueName = ({ venueName, isFbHome }: Pick<EspnFixtureMatch, 'venueName' | 'isFbHome'>): string | null => {
    if (!venueName) return null;
    if (isFbHome && /ulker|ülker|sukru|şükrü|saracoğlu|saracoglu/i.test(venueName)) {
        return 'Chobani Stadyumu Şükrü Saracoğlu Spor Kompleksi';
    }
    return localizeVenueName(venueName);
};
