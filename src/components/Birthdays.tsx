import { useEffect, useState } from 'react';
import { BACKEND_URL } from '../services/api/base';
import { onKeptValue } from '../services/keptValue';
import { listTodaysBirthdays, type PlayerBirthday } from '../utils/birthdays';
import { localizePlayerName } from '../utils/playerDisplay';
import PlayerButton from './player/PlayerButton';
import PlayerAvatar from './statistics/PlayerAvatar';

/** One row for each player whose birthday is today; nothing on other days. */
const Birthdays = () => {
    const [birthdays, setBirthdays] = useState<PlayerBirthday[]>([]);

    useEffect(() => onKeptValue('cache/birthdays', (snapshot) => {
        const value = snapshot.val() as PlayerBirthday[] | null;
        setBirthdays(Array.isArray(value) ? value : []);
    }, () => setBirthdays([])), []);

    const today = listTodaysBirthdays(birthdays);
    if (today.length === 0) return null;

    return (
        <section className="page-section" aria-label="Doğum günü">
            <ul className="space-y-3">
                {today.map(({ id, name, age }) => (
                    <li key={id}>
                        <PlayerButton name={name} playerId={id} className="flex w-full items-center gap-3 text-left">
                            <PlayerAvatar name={name} photo={`${BACKEND_URL}/player-image/${id}`} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-white">{localizePlayerName(name)}</span>
                                <span className="block text-xs text-[var(--app-muted)]">Bugün doğum günü, {age} yaşına girdi</span>
                            </span>
                        </PlayerButton>
                    </li>
                ))}
            </ul>
        </section>
    );
};

export default Birthdays;
