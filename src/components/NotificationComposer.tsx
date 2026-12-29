import { useEffect, useState } from 'react';
import { ArrowLeft, Pencil, Plus, Users } from 'lucide-react';
import {
    createAdminNotificationGroup,
    deleteAdminNotificationGroup,
    fetchAdminNotificationGroups,
    fetchAdminNotificationUsers,
    sendAdminNotificationBroadcast,
    sendAdminNotificationTest,
    updateAdminNotificationGroup,
    type AdminNotificationAudience,
    type AdminNotificationGroup,
    type AdminNotificationPayload,
    type AdminNotificationUser
} from '../services/admin';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import NotificationPeoplePicker from './NotificationPeoplePicker';

const APP_URL = 'https://omerkalay.com/fenerbahce-fan-hub/';

const MAX_URL_LENGTH = 1000;

/** The typed link as a full https address, `APP_URL` when left empty, or null when it can't be opened. */
const parseLink = (text: string): string | null => {
    const typed = text.trim();
    if (!typed) return APP_URL;
    try {
        const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`);
        const isValid = url.protocol === 'https:' && !url.username && !url.password
            && url.hostname.includes('.') && url.href.length <= MAX_URL_LENGTH;
        return isValid ? url.href : null;
    } catch {
        return null;
    }
};

type AudienceType = AdminNotificationAudience['type'];
type View =
    | { name: 'write' }
    /** `group` is null while picking people for one send, `new` for a new group. */
    | { name: 'people'; group: AdminNotificationGroup | 'new' | null }
    | { name: 'check'; payload: AdminNotificationPayload; testId: string; expiresAt: number };

const AUDIENCES: Array<{ id: AudienceType; label: string }> = [
    { id: 'topic', label: 'Herkes' },
    { id: 'users', label: 'Kişi seç' },
    { id: 'group', label: 'Grup' }
];

const messageOf = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

interface NotificationComposerProps {
    onClose: () => void;
    onSent: (notice: string) => void;
}

/** Writes a push, tries it on the admin's own devices, then sends that same push to the chosen fans. */
const NotificationComposer = ({ onClose, onSent }: NotificationComposerProps) => {
    const [view, setView] = useState<View>({ name: 'write' });
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [url, setUrl] = useState('');
    const [showUrl, setShowUrl] = useState(false);
    const [audienceType, setAudienceType] = useState<AudienceType>('topic');
    const [userUids, setUserUids] = useState<string[]>([]);
    const [groups, setGroups] = useState<AdminNotificationGroup[] | null>(null);
    const [groupId, setGroupId] = useState<string | null>(null);
    const [users, setUsers] = useState<AdminNotificationUser[] | null>(null);
    const [nextPageToken, setNextPageToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useBodyScrollLock(true);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const group = groups?.find((item) => item.id === groupId) || null;
    const audience: AdminNotificationAudience | null = audienceType === 'topic'
        ? { type: 'topic', topic: 'all_fans' }
        : audienceType === 'users'
            ? userUids.length > 0 ? { type: 'users', userUids: [...userUids].sort() } : null
            : group ? { type: 'group', groupId: group.id, revision: group.revision } : null;
    const targetLabel = audienceType === 'topic' ? 'Herkese' : audienceType === 'users' ? `${userUids.length} kişiye` : `${group?.name} grubuna`;
    const canTest = !busy && Boolean(title.trim() && body.trim() && audience);

    const loadUsers = async (pageToken?: string) => {
        setLoading(true);
        setError(null);
        try {
            const page = await fetchAdminNotificationUsers(pageToken);
            setUsers((current) => [...new Map([...(pageToken ? current || [] : []), ...page.users].map((user) => [user.id, user])).values()]);
            setNextPageToken(page.nextPageToken);
        } catch (loadError) {
            setError(messageOf(loadError, 'Kullanıcılar yüklenemedi.'));
        } finally {
            setLoading(false);
        }
    };

    const loadGroups = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await fetchAdminNotificationGroups();
            setGroups(result.groups);
            setGroupId(result.groups[0]?.id || null);
        } catch (loadError) {
            setError(messageOf(loadError, 'Gruplar yüklenemedi.'));
        } finally {
            setLoading(false);
        }
    };

    const openPeople = (target: AdminNotificationGroup | 'new' | null) => {
        setError(null);
        setView({ name: 'people', group: target });
        if (!users && !loading) void loadUsers();
    };

    const chooseAudience = (type: AudienceType) => {
        setAudienceType(type);
        setError(null);
        if (type === 'group' && !groups && !loading) void loadGroups();
        if (type === 'users' && userUids.length === 0) openPeople(null);
    };

    const goBack = () => {
        setError(null);
        setView({ name: 'write' });
    };

    const run = async (action: () => Promise<void>, fallback: string) => {
        setBusy(true);
        setError(null);
        try {
            await action();
        } catch (actionError) {
            setError(messageOf(actionError, fallback));
        } finally {
            setBusy(false);
        }
    };

    const savePeople = (selected: string[], name: string) => {
        if (view.name !== 'people') return;
        if (!view.group) {
            setUserUids(selected);
            goBack();
            return;
        }
        const target = view.group;
        void run(async () => {
            const { group: saved } = target === 'new'
                ? await createAdminNotificationGroup(name, selected)
                : await updateAdminNotificationGroup(target, name, selected);
            setGroups((current) => [saved, ...(current || []).filter((item) => item.id !== saved.id)]);
            setGroupId(saved.id);
            setView({ name: 'write' });
        }, 'Grup kaydedilemedi.');
    };

    const deleteGroup = (target: AdminNotificationGroup) => run(async () => {
        await deleteAdminNotificationGroup(target);
        const remaining = (groups || []).filter((item) => item.id !== target.id);
        setGroups(remaining);
        if (groupId === target.id) setGroupId(remaining[0]?.id || null);
        setView({ name: 'write' });
    }, 'Grup silinemedi.');

    const sendTest = () => {
        if (!audience || !canTest) return;
        const link = parseLink(url);
        if (!link) {
            setError('Bu link açılmaz. https:// ile başlayan tam adresi yapıştır.');
            return;
        }
        const payload = { title: title.trim(), body: body.trim(), url: link, audience };
        void run(async () => {
            const { testId, expiresAt } = await sendAdminNotificationTest(payload);
            setView({ name: 'check', payload, testId, expiresAt });
        }, 'Deneme gönderilemedi.');
    };

    const send = async () => {
        if (view.name !== 'check') return;
        if (view.expiresAt <= Date.now()) {
            setView({ name: 'write' });
            setError('Denemenin süresi doldu. Bir kez daha kendine gönder.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const { delivery } = await sendAdminNotificationBroadcast(view.payload, view.testId);
            const missed = delivery ? delivery.failed + delivery.skipped : 0;
            onSent(delivery
                ? `Bildirim ${delivery.accepted} kişiye gitti${missed > 0 ? `, ${missed} kişiye ulaşmadı` : ''}.`
                : 'Bildirim herkese gönderildi.');
        } catch (sendError) {
            // The server accepts each test once, so another try starts from a new test.
            setView({ name: 'write' });
            setError(sendError instanceof TypeError
                ? 'Bağlantı koptu, bildirim gitmiş olabilir. Yeniden göndermeden önce kontrol et.'
                : messageOf(sendError, 'Bildirim gönderilemedi.'));
            setBusy(false);
        }
    };

    const heading = view.name === 'check'
        ? 'Telefonuna geldi mi?'
        : view.name === 'write' ? 'Bildirim gönder' : !view.group ? 'Kişi seç' : view.group === 'new' ? 'Yeni grup' : 'Grubu düzenle';

    // A stray tap or pull must not throw away what is already written; the X still closes.
    const hasDraft = view.name !== 'write' || Boolean(title.trim() || body.trim() || url.trim()) || userUids.length > 0;

    return (
        <ModalViewport
            onClose={onClose}
            pullToClose={!hasDraft}
            className="settings-backdrop fixed inset-0 flex items-end justify-center z-[100] animate-fadeIn sm:items-center"
            onMouseDown={hasDraft ? undefined : onClose}
        >
            <div
                className="settings-dialog share-composer w-full max-w-md animate-slideUp"
                role="dialog"
                aria-modal="true"
                aria-labelledby="notification-composer-title"
                onMouseDown={(event) => event.stopPropagation()}
            >
                <div className="settings-header">
                    <div className="flex min-w-0 items-center gap-1">
                        {view.name !== 'write' && (
                            <button type="button" onClick={goBack} disabled={busy} aria-label="Geri" className="-my-2 -ml-3 grid h-11 w-11 shrink-0 place-items-center text-[var(--app-muted)]">
                                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                            </button>
                        )}
                        <h2 id="notification-composer-title">{heading}</h2>
                    </div>
                    <CloseButton onClick={onClose} label="Bildirim ekranını kapat" className="-my-2 -mr-3" />
                </div>

                {view.name === 'write' && (
                    <>
                        <div className="share-composer-body">
                            <div className="share-composer-caption" role="group" aria-label="Kime">
                                <span>Kime</span>
                                <div className="fan-poll-durations">
                                    {AUDIENCES.map(({ id, label }) => (
                                        <button key={id} type="button" aria-pressed={audienceType === id} onClick={() => chooseAudience(id)}>{label}</button>
                                    ))}
                                </div>
                                {audienceType === 'topic' && <small>Önemli duyuruları açık olan herkes alır.</small>}
                                {audienceType === 'users' && (
                                    <button type="button" className="notification-target" onClick={() => openPeople(null)}>
                                        <Users className="h-5 w-5" aria-hidden="true" />
                                        <span>{userUids.length > 0 ? `${userUids.length} kişi seçili` : 'Henüz kimse seçilmedi'}</span>
                                        <strong>{userUids.length > 0 ? 'Değiştir' : 'Seç'}</strong>
                                    </button>
                                )}
                                {audienceType === 'group' && (
                                    <div className="notification-groups">
                                        {loading && <small role="status">Gruplar yükleniyor...</small>}
                                        {!loading && !groups && <button type="button" className="fan-poll-add" onClick={() => void loadGroups()}>Tekrar dene</button>}
                                        {groups?.map((item) => (
                                            <div key={item.id}>
                                                <button type="button" aria-pressed={item.id === groupId} onClick={() => setGroupId(item.id)}>
                                                    <span className="notification-radio" aria-hidden="true" />
                                                    <span className="min-w-0 flex-1 truncate">{item.name}</span>
                                                    <small>{item.userUids.length} kişi</small>
                                                </button>
                                                <button type="button" onClick={() => openPeople(item)} aria-label={`${item.name} grubunu düzenle`}>
                                                    <Pencil className="h-4 w-4" aria-hidden="true" />
                                                </button>
                                            </div>
                                        ))}
                                        {groups && (
                                            <button type="button" className="fan-poll-add" onClick={() => openPeople('new')}>
                                                <Plus className="h-4 w-4" aria-hidden="true" />
                                                Yeni grup
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            <label className="share-composer-caption">
                                <span>Başlık</span>
                                <input type="text" value={title} maxLength={60} onChange={(event) => setTitle(event.target.value)} placeholder="Örneğin: Kadro açıklandı" />
                            </label>
                            <label className="share-composer-caption">
                                <span>Mesaj</span>
                                <textarea value={body} maxLength={180} rows={3} onChange={(event) => setBody(event.target.value)} placeholder="Bildirimde görünecek yazı" />
                            </label>
                            {showUrl ? (
                                <label className="share-composer-caption">
                                    <span>Link <small>boşsa site açılır</small></span>
                                    <input type="url" inputMode="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" aria-label="Link" />
                                    <small>YouTube, TikTok, X, haber sitesi, istediğin sayfa olur.</small>
                                </label>
                            ) : (
                                <button type="button" className="fan-poll-add" onClick={() => setShowUrl(true)}>
                                    <Plus className="h-4 w-4" aria-hidden="true" />
                                    Link ekle
                                </button>
                            )}
                            {error && <p role="alert" className="share-composer-error">{error}</p>}
                        </div>
                        <button type="button" className="notify-button notify-button-primary w-full" disabled={!canTest} onClick={sendTest}>
                            {busy ? 'Gönderiliyor...' : 'Önce bana gönder'}
                        </button>
                    </>
                )}

                {view.name === 'people' && (
                    <NotificationPeoplePicker
                        key={view.group === 'new' ? 'new' : view.group?.id || 'users'}
                        group={view.group}
                        initialUserUids={view.group === null ? userUids : view.group === 'new' ? [] : view.group.userUids}
                        users={users}
                        loading={loading}
                        busy={busy}
                        error={error}
                        onLoadMore={nextPageToken ? () => void loadUsers(nextPageToken) : null}
                        onRetry={() => void loadUsers()}
                        onSave={savePeople}
                        onDelete={(target) => void deleteGroup(target)}
                    />
                )}

                {view.name === 'check' && (
                    <>
                        <div className="share-composer-body">
                            <div className="notification-preview">
                                <img src={`${import.meta.env.BASE_URL}pwa-192.png`} alt="" />
                                <span>
                                    <strong>{view.payload.title}</strong>
                                    <span>{view.payload.body}</span>
                                </span>
                            </div>
                            <p className="share-composer-hint">Bu bildirim az önce sadece senin cihazlarına gitti. İyi görünüyorsa gönderebilirsin.</p>
                            {view.payload.url !== APP_URL && (
                                <p className="share-composer-hint break-words">Dokununca {new URL(view.payload.url).hostname.replace(/^www\./, '')} açılır.</p>
                            )}
                        </div>
                        <button type="button" className="notify-button notify-button-primary w-full" disabled={busy} onClick={() => void send()}>
                            {busy ? 'Gönderiliyor...' : `${targetLabel} gönder`}
                        </button>
                        <button type="button" className="notify-button w-full" disabled={busy} onClick={goBack}>Düzelt</button>
                    </>
                )}
            </div>
        </ModalViewport>
    );
};

export default NotificationComposer;
