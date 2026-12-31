import { BACKEND_URL } from '../../services/api/base';
import type { PlayerStatusEntry } from '../../types';
import { isUnavailable } from '../../utils/playerAvailability';
import { localizePlayerName } from '../../utils/playerDisplay';
import { PlayerAvailabilityIcon } from '../PlayerAvailabilityMark';
import PlayerButton from '../player/PlayerButton';
import PlayerAvatar from './PlayerAvatar';

interface PlayerStatusSectionProps {
    entries: PlayerStatusEntry[];
}

const STATUS_LABELS: Record<PlayerStatusEntry['status'], string> = {
    injured: 'Sakat',
    suspended: 'Cezalı',
    doubtful: 'Belirsiz',
    'card-risk': 'Sınırda',
    fit: 'Uygun'
};

/** Who is out comes first, a player one card away from a ban last. */
const STATUS_ORDER = ['injured', 'suspended', 'doubtful', 'card-risk'] as const;

const formatPlayerStatusRelativeTime = (timestamp: number): string => {
    const elapsed = Math.max(0, Date.now() - timestamp);
    const hoursAgo = Math.floor(elapsed / (1000 * 60 * 60));
    if (hoursAgo < 1) return 'Az önce';
    if (hoursAgo < 24) return `${hoursAgo} saat önce`;
    return `${Math.floor(hoursAgo / 24)} gün önce`;
};

const StatusRow = ({ entry }: { entry: PlayerStatusEntry }) => {
    const squadId = entry.source === 'squad' && entry.playerId ? Number(entry.playerId) : undefined;
    const showsReturn = Boolean(entry.returnDate) && (entry.status === 'injured' || entry.status === 'doubtful');
    return (
        <PlayerButton name={entry.name} playerId={squadId} className="flex w-full items-center gap-3 py-3 text-left">
            <span className="relative shrink-0">
                <PlayerAvatar name={entry.name} photo={squadId ? `${BACKEND_URL}/player-image/${squadId}` : null} />
                {isUnavailable(entry) && (
                    // The word at the end of the row already says it.
                    <span aria-hidden="true"><PlayerAvailabilityIcon entry={entry} className="-bottom-0.5 -right-1" /></span>
                )}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-white">{localizePlayerName(entry.name)}</span>
                {entry.detail && <span className="block text-xs text-slate-400">{entry.detail}</span>}
                {showsReturn && <span className="block text-xs text-slate-400">Tahmini dönüş: {entry.returnDate}</span>}
            </span>
            <span className="shrink-0 text-sm font-semibold text-white">{STATUS_LABELS[entry.status]}</span>
        </PlayerButton>
    );
};

const PlayerStatusSection = ({ entries }: PlayerStatusSectionProps) => {
    const latestUpdatedAt = entries.reduce((latest, entry) => Math.max(latest, entry.updatedAt || 0), 0);
    const shown = STATUS_ORDER.flatMap((status) => entries.filter((entry) => entry.status === status));

    if (shown.length === 0) return null;

    return (
        <section className="page-section">
            <h3 className="text-base font-bold text-white">Sakatlık ve Ceza Durumu</h3>
            <ul className="mt-1">
                {shown.map((entry, index) => (
                    <li key={`${entry.playerId || entry.name}-${index}`} className="border-b border-white/5 last:border-0">
                        <StatusRow entry={entry} />
                    </li>
                ))}
            </ul>
            {latestUpdatedAt > 0 && (
                <p className="mt-3 text-right text-xs text-slate-400">Son güncelleme: {formatPlayerStatusRelativeTime(latestUpdatedAt)}</p>
            )}
        </section>
    );
};

export default PlayerStatusSection;
