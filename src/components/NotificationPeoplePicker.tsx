import { useState } from 'react';
import { Search } from 'lucide-react';
import type { AdminNotificationGroup, AdminNotificationUser, AdminNotificationUserStatus } from '../services/admin';
import PlayerImage from './PlayerImage';

const MAX_PEOPLE = 25;
const STATUS_LABELS: Record<Exclude<AdminNotificationUserStatus, 'eligible'>, string> = {
    no_device: 'Kayıtlı cihazı yok',
    opted_out: 'Bildirimi kapalı',
    disabled: 'Hesabı kapalı',
    unsupported: 'Seçilemiyor'
};

interface NotificationPeoplePickerProps {
    /** null picks people for one send; otherwise the list is saved as a group. */
    group: AdminNotificationGroup | 'new' | null;
    initialUserUids: string[];
    users: AdminNotificationUser[] | null;
    loading: boolean;
    busy: boolean;
    error: string | null;
    onLoadMore: (() => void) | null;
    onRetry: () => void;
    onSave: (userUids: string[], name: string) => void;
    onDelete: (group: AdminNotificationGroup) => void;
}

const NotificationPeoplePicker = ({
    group, initialUserUids, users, loading, busy, error, onLoadMore, onRetry, onSave, onDelete
}: NotificationPeoplePickerProps) => {
    const existing = group && group !== 'new' ? group : null;
    const [selected, setSelected] = useState(initialUserUids);
    const [name, setName] = useState(existing?.name || '');
    const [search, setSearch] = useState('');
    const [confirmingDelete, setConfirmingDelete] = useState(false);

    const searchKey = search.trim().toLocaleLowerCase('tr-TR');
    const shown = (users || [])
        .filter((user) => `${user.displayName} ${user.maskedEmail || ''}`.toLocaleLowerCase('tr-TR').includes(searchKey))
        .sort((left, right) => Number(right.eligible) - Number(left.eligible));
    const isFull = selected.length >= MAX_PEOPLE;
    const canSave = !busy && selected.length > 0 && (!group || name.trim().length >= 2);

    const toggle = (uid: string) => setSelected((current) => (
        current.includes(uid) ? current.filter((id) => id !== uid) : [...current, uid]
    ));

    return (
        <>
            <div className="share-composer-body">
                {group && (
                    <label className="share-composer-caption">
                        <span>Grup adı</span>
                        <input type="text" value={name} maxLength={40} onChange={(event) => setName(event.target.value)} placeholder="Örneğin: Maç ekibi" />
                    </label>
                )}
                <label className="share-composer-link">
                    <Search className="h-5 w-5" aria-hidden="true" />
                    <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="İsim ara" aria-label="İsim ara" />
                </label>
                <div className="notification-people">
                    {shown.map((user) => {
                        const isSelected = selected.includes(user.id);
                        return (
                            <label key={user.id} className={user.eligible || isSelected ? '' : 'is-off'}>
                                <span className="notification-face">
                                    <PlayerImage src={user.photoURL} alt="" className="h-full w-full object-cover" fallback={<span>{user.displayName.slice(0, 1).toLocaleUpperCase('tr-TR')}</span>} />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <strong>{user.displayName}</strong>
                                    <small>{user.notificationStatus === 'eligible' ? user.maskedEmail || 'E-postası yok' : STATUS_LABELS[user.notificationStatus]}</small>
                                </span>
                                <input
                                    type="checkbox"
                                    checked={isSelected}
                                    disabled={!isSelected && (!user.eligible || isFull)}
                                    onChange={() => toggle(user.id)}
                                    aria-label={user.displayName}
                                />
                            </label>
                        );
                    })}
                </div>
                {loading && <p className="share-composer-hint" role="status">Kullanıcılar yükleniyor...</p>}
                {!loading && !users && <button type="button" className="fan-poll-add" onClick={onRetry}>Tekrar dene</button>}
                {!loading && users && shown.length === 0 && <p className="share-composer-hint">Bu isimde biri yok.</p>}
                {!loading && users && onLoadMore && <button type="button" className="fan-poll-add" onClick={onLoadMore}>Daha fazla göster</button>}
                {error && <p role="alert" className="share-composer-error">{error}</p>}
            </div>
            <p className="share-composer-hint">{selected.length} kişi seçili, en fazla {MAX_PEOPLE} olur.</p>
            <button type="button" className="notify-button notify-button-primary w-full" disabled={!canSave} onClick={() => onSave(selected, name.trim())}>
                {group ? (busy ? 'Kaydediliyor...' : 'Grubu kaydet') : 'Tamam'}
            </button>
            {existing && (confirmingDelete ? (
                <div className="flex min-h-11 items-center gap-4 text-sm font-semibold text-[var(--app-muted)]">
                    <span className="mr-auto">Grup silinsin mi?</span>
                    <button type="button" className="min-h-11 px-1" disabled={busy} onClick={() => setConfirmingDelete(false)}>Vazgeç</button>
                    <button type="button" className="min-h-11 px-1 text-red-300" disabled={busy} onClick={() => onDelete(existing)}>Evet, sil</button>
                </div>
            ) : (
                <button type="button" className="min-h-11 text-sm font-semibold text-[var(--app-muted)]" disabled={busy} onClick={() => setConfirmingDelete(true)}>Grubu sil</button>
            ))}
        </>
    );
};

export default NotificationPeoplePicker;
