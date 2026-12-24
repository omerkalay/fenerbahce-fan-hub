import { useEffect, useState, useSyncExternalStore } from 'react';
import { WifiOff } from 'lucide-react';
import { getSavedAt, getStaleResources, subscribeSavedData, type SavedResource } from '../utils/savedData';

interface OfflineNoticeProps {
    /** The saved data this page shows; empty for a page that only works online. */
    resources: SavedResource[];
    className?: string;
}

const isOnline = () => navigator.onLine;

const describeAge = (savedAt: number, now: number): string => {
    const minutes = Math.floor((now - savedAt) / 60_000);
    if (minutes < 1) return 'Az önceki';
    if (minutes < 60) return `${minutes} dakika önceki`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} saat önceki`;
    return `${Math.floor(minutes / (24 * 60))} gün önceki`;
};

/** Says that the page shows saved data, and how old that data is. */
const OfflineNotice = ({ resources, className = '' }: OfflineNoticeProps) => {
    const online = useSyncExternalStore(subscribeSavedData, isOnline);
    const staleResources = useSyncExternalStore(subscribeSavedData, getStaleResources);
    const visible = !online || resources.some((resource) => staleResources.has(resource));
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        if (!visible) return;
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, [visible]);

    if (!visible) return null;

    const savedTimes = resources
        .filter((resource) => !online || staleResources.has(resource))
        .map(getSavedAt)
        .filter((savedAt): savedAt is number => savedAt !== null);
    const detail = savedTimes.length > 0
        ? `${describeAge(Math.min(...savedTimes), now)} bilgileri görüyorsun.`
        : 'Bu sayfa internetle açılır.';

    return (
        <div role="status" className={`flex items-center gap-3 border-b border-[var(--app-border)] px-4 pb-3.5 ${className}`}>
            <WifiOff className="h-5 w-5 shrink-0 text-[var(--app-accent)]" aria-hidden="true" />
            <p className="min-w-0 text-[13px] leading-snug text-[var(--app-muted)]">
                <b className="font-bold text-[var(--app-text)]">{online ? 'Bağlantı zayıf.' : 'İnternet yok.'}</b> {detail}
            </p>
        </div>
    );
};

export default OfflineNotice;
