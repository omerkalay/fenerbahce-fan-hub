import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { fetchAdminPushHistory, type AdminPush } from '../../services/admin';
import { useShowMore } from '../../hooks/useShowMore';
import { formatAdminTime } from '../../utils/adminTime';
import BottomSheet from '../BottomSheet';
import ShowMoreButton from '../ShowMoreButton';
import { AdminSection } from './AdminUi';

const SHORT_LIST = 3;

const KIND_LABELS: Record<AdminPush['kind'], string> = {
    share: 'Paylaşım',
    poll: 'Anket',
    everyone: 'Herkese',
    chosen: 'Seçtiklerine'
};

const describePush = (push: AdminPush) => `${KIND_LABELS[push.kind]} · ${formatAdminTime(push.at)}`;

/** The figure of a row, and what did not arrive under it. */
const summarize = ({ failed, delivery, devices }: AdminPush): { main: string; note: string | null } => {
    if (failed) return { main: 'Gönderilemedi', note: null };
    if (delivery) {
        return { main: `${delivery.reached} kişi`, note: delivery.missed > 0 ? `${delivery.missed} kişiye gitmedi` : null };
    }
    return { main: devices === null ? 'Gönderildi' : `${devices} cihaz`, note: null };
};

const explain = ({ failed, delivery, devices }: AdminPush): string => {
    if (failed) return 'Gönderirken hata çıktı, kaç kişiye gittiği bilinmiyor.';
    if (delivery) return 'Gitti: Google bildirimi kabul etti. Telefonda çıktığı ya da okunduğu buradan görünmez.';
    if (devices !== null) return 'Bu eski bir bildirim. O zaman kişi değil cihaz sayılıyordu, gitmeyenler de yazılmıyordu.';
    return 'Herkese giden bildirimlerde Google kişi sayısı vermiyor.';
};

const PushSheet = ({ push, onClose }: { push: AdminPush; onClose: () => void }) => {
    const rows: Array<[string, number]> = push.delivery
        ? [['Gitti', push.delivery.reached], ['Gitmedi', push.delivery.missed], ['Bildirimi kapalı', push.delivery.off]]
        : push.devices !== null ? [['Giden cihaz', push.devices]] : [];
    return (
        <BottomSheet title={push.title || KIND_LABELS[push.kind]} subtitle={push.title ? describePush(push) : formatAdminTime(push.at) ?? undefined} onClose={onClose}>
            <div className="px-5 pb-5">
                {push.body && <p className="break-words pb-3 text-sm text-[var(--app-text-soft)]">{push.body}</p>}
                {rows.length > 0 && (
                    <dl className="divide-y divide-white/5">
                        {rows.map(([label, count]) => (
                            <div key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                                <dt className="font-semibold text-[var(--app-text)]">{label}</dt>
                                <dd className="font-bold tabular-nums text-[var(--app-text)]">{count}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                <p className="mt-2 text-xs text-[var(--app-muted)]">{explain(push)}</p>
            </div>
        </BottomSheet>
    );
};

/** Shares, polls and messages the admin sent as a push, and how many people each one went to. */
const AdminPushHistory = () => {
    const [pushes, setPushes] = useState<AdminPush[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState<AdminPush | null>(null);
    const list = useShowMore();

    useEffect(() => {
        let cancelled = false;
        fetchAdminPushHistory()
            .then((result) => { if (!cancelled) setPushes(result.pushes); })
            .catch((loadError: Error) => { if (!cancelled) setError(loadError.message); });
        return () => { cancelled = true; };
    }, []);

    return (
        <AdminSection title="Geçmiş bildirimler" hint={pushes?.length === 0 ? 'Henüz bildirim göndermedin.' : 'Senin gönderdiklerin. Dokununca ayrıntısı açılır.'}>
            {error && <p role="alert" className="text-sm text-[var(--app-muted)]">Liste yüklenemedi. {error}</p>}
            {pushes && (
                <ul>
                    {pushes.slice(0, list.expanded ? undefined : SHORT_LIST).map((push) => {
                        const { main, note } = summarize(push);
                        return (
                            <li key={push.id}>
                                <button
                                    type="button"
                                    onClick={() => setOpen(push)}
                                    className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2 text-left active:bg-[var(--app-wash)]"
                                >
                                    <span className="min-w-0 flex-1">
                                        <strong className="block truncate text-sm font-semibold">{push.title || push.body || KIND_LABELS[push.kind]}</strong>
                                        <span className="block text-xs text-[var(--app-muted)]">{describePush(push)}</span>
                                    </span>
                                    <span className="shrink-0 text-right">
                                        <span className="block text-sm font-bold tabular-nums">{main}</span>
                                        {note && <span className="block text-xs text-[var(--app-muted)]">{note}</span>}
                                    </span>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--app-muted)]" aria-hidden="true" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
            {pushes && pushes.length > SHORT_LIST && <ShowMoreButton {...list} />}
            {open && <PushSheet push={open} onClose={() => setOpen(null)} />}
        </AdminSection>
    );
};

export default AdminPushHistory;
