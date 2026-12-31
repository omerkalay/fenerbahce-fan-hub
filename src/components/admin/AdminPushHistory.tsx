import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { fetchAdminPushHistory, type AdminFan, type AdminPush } from '../../services/admin';
import { useShowMore } from '../../hooks/useShowMore';
import { formatAdminTime } from '../../utils/adminTime';
import BottomSheet from '../BottomSheet';
import ShowMoreButton from '../ShowMoreButton';
import { Block, Person } from './AdminFanSheets';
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

const explain = ({ kind, failed, delivery, devices }: AdminPush): string => {
    if (failed) return 'Gönderirken hata çıktı, kaç kişiye gittiği bilinmiyor.';
    if (delivery && kind === 'everyone') return 'Gitti: Google’a göre cihazı bildirimi alabiliyor. Giriş yapmamış eski cihazlara da gider ama onlar burada görünmez.';
    if (delivery) return 'Gitti: Google bildirimi kabul etti. Telefonda çıktığı ya da okunduğu buradan görünmez.';
    if (devices !== null) return 'Bu eski bir bildirim. O zaman kişi değil cihaz sayılıyordu, gitmeyenler de yazılmıyordu.';
    return 'Bu eski bir bildirim. Kimlere gittiği o zaman yazılmıyordu.';
};

const GROUPS = [['Gitti', 'reached'], ['Gitmedi', 'missed'], ['Bildirimi kapalı', 'off']] as const;

const PushSheet = ({ push, fans, onClose }: { push: AdminPush; fans: AdminFan[] | null; onClose: () => void }) => (
    <BottomSheet
        title={push.title || KIND_LABELS[push.kind]}
        subtitle={push.title ? describePush(push) : formatAdminTime(push.at) ?? undefined}
        onClose={onClose}
    >
        <div className="px-5 pb-4 text-sm text-[var(--app-text-soft)]">
            {push.body && <p className="break-words">{push.body}</p>}
            <p className="mt-2 text-xs text-[var(--app-muted)]">{explain(push)}</p>
        </div>
        {push.delivery && GROUPS.map(([title, key]) => {
            const people = fans && push.people ? push.people[key] : [];
            return (
                <Block key={key} title={title} count={push.delivery?.[key]}>
                    {people.length > 0 && (
                        <ul className="mt-2">
                            {people.map((id) => <Person key={id} fan={fans?.find((fan) => fan.id === id)} />)}
                        </ul>
                    )}
                </Block>
            );
        })}
        {push.devices !== null && <Block title="Giden cihaz" count={push.devices}>{null}</Block>}
    </BottomSheet>
);

/** Shares, polls and messages the admin sent as a push, and who each one went to. */
const AdminPushHistory = ({ fans }: { fans: AdminFan[] | null }) => {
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
        <AdminSection title="Geçmiş bildirimler" hint={pushes?.length === 0 ? 'Henüz bildirim göndermedin.' : 'Senin gönderdiklerin. Dokununca kime gittiği açılır.'}>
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
            {open && <PushSheet push={open} fans={fans} onClose={() => setOpen(null)} />}
        </AdminSection>
    );
};

export default AdminPushHistory;
