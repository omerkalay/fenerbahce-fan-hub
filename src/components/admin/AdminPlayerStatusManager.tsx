import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { Player } from '../../types';
import type {
    AdminPlayerStatus,
    AdminPlayerStatusEntry,
    AdminPlayerStatusState
} from '../../services/admin';
import BottomSheet from '../BottomSheet';
import PlayerImage from '../PlayerImage';
import AdminCardCounts from './AdminCardCounts';
import { ADMIN_BUTTON, ADMIN_PRIMARY_BUTTON, AdminConfirmButton, AdminSection } from './AdminUi';

interface AdminPlayerStatusManagerProps {
    state: AdminPlayerStatusState | null;
    squad: Player[];
    busy: boolean;
    onSave: (entries: AdminPlayerStatusEntry[], hiddenAuto: string[]) => Promise<void>;
    onPublish: (entries: AdminPlayerStatusEntry[], hiddenAuto: string[]) => Promise<void>;
    onRefreshCards?: () => Promise<void>;
    onAdjustCards?: (playerKey: string, delta: number) => Promise<void>;
}

const STATUS_OPTIONS: Array<{ value: AdminPlayerStatus; label: string }> = [
    { value: 'injured', label: 'Sakat' },
    { value: 'suspended', label: 'Cezalı' },
    { value: 'doubtful', label: 'Belirsiz' },
    { value: 'card-risk', label: 'Kart sınırında' }
];

const DESCRIPTION_PRESETS: Record<AdminPlayerStatus, string[]> = {
    injured: [
        'Kas sakatlığı',
        'Diz sakatlığı',
        'Ayak bileği sakatlığı',
        'Hastalık',
        'Düşük kondisyon',
        'Sakatlığı belirsiz'
    ],
    suspended: [
        '1 maç ceza',
        '2 maç ceza',
        '3 maç ceza',
        'Kırmızı kart cezası',
        'Kart cezası',
        'Disiplin cezası'
    ],
    doubtful: [
        'Hastalık',
        'Düşük kondisyon',
        'Durumu belirsiz',
        'Maç saati belli olacak',
        'Tedavisi sürüyor',
        'Takımla çalışmalara başladı'
    ],
    'card-risk': ['3 sarı kart', '7 sarı kart', '11 sarı kart']
};

const RETURN_DATE_PRESETS = [
    'Belirsiz',
    'Maç saati',
    '1 hafta',
    '2 hafta',
    '3-4 hafta',
    '1 ay',
    'Milli ara sonrası',
    'Sezonu kapattı'
];
const FIELD_CLASS = 'min-h-11 w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-wash)] px-3.5 text-base text-[var(--app-text)] outline-none placeholder:text-[var(--app-muted)] focus:border-yellow-400 disabled:opacity-60';
const LABEL_CLASS = 'mb-1.5 block text-sm font-bold text-[var(--app-text)]';
const SESSION_STARTED_AT = Date.now();

const normalizeName = (value: string) => value.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');

const hydrateEntries = (entries: AdminPlayerStatusEntry[], squad: Player[]): AdminPlayerStatusEntry[] => {
    const squadByName = new Map(squad.map((player) => [normalizeName(player.name), player]));
    return entries.map((entry) => {
        const matchingPlayer = squadByName.get(normalizeName(entry.name));
        if (!matchingPlayer || (entry.source === 'manual' && !entry.playerId.startsWith('legacy-'))) return entry;
        return {
            ...entry,
            playerId: String(matchingPlayer.id),
            source: 'squad',
            name: matchingPlayer.name
        };
    });
};

/** A draft holds only the admin's own entries, so the live automatic ones are added back. */
const resolveEntries = (state: AdminPlayerStatusState | null): AdminPlayerStatusEntry[] => {
    if (!state?.draft) return state?.published || [];
    const { entries, hiddenAuto = [] } = state.draft;
    return [
        ...entries,
        ...state.published.filter((entry) => (
            entry.auto
            && !hiddenAuto.includes(entry.playerId)
            && !entries.some((own) => own.playerId === entry.playerId || normalizeName(own.name) === normalizeName(entry.name))
        ))
    ];
};

const createSquadEntry = (player: Player): AdminPlayerStatusEntry => ({
    playerId: String(player.id),
    source: 'squad',
    name: player.name,
    status: 'injured',
    detail: '',
    returnDate: ''
});

const createManualEntry = (): AdminPlayerStatusEntry => ({
    playerId: '',
    source: 'manual',
    name: '',
    status: 'injured',
    detail: '',
    returnDate: ''
});

const PlayerAvatar = ({ player, name }: { player?: Player; name: string }) => (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--app-wash-strong)] text-sm font-bold text-[var(--app-text-soft)]">
        <PlayerImage
            src={player?.photo}
            alt=""
            className="h-full w-full object-cover"
            fallback={<span>{name.trim().charAt(0).toLocaleUpperCase('tr-TR') || '?'}</span>}
        />
    </span>
);

const Chips = ({ label, options, value, onChange }: {
    label: string;
    options: Array<{ value: string; label: string }>;
    value: string;
    onChange: (value: string) => void;
}) => (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((option) => (
            <button
                key={option.value}
                type="button"
                aria-pressed={value === option.value}
                onClick={() => onChange(option.value)}
                className={`min-h-9 rounded-full px-3.5 text-[13px] font-semibold ${value === option.value ? 'bg-yellow-400 text-slate-950' : 'bg-[var(--app-wash-strong)] text-[var(--app-text-soft)]'}`}
            >{option.label}</button>
        ))}
    </div>
);

const toOptions = (values: string[]) => values.map((value) => ({ value, label: value }));

const AdminPlayerStatusManager = ({
    state,
    squad,
    busy,
    onSave,
    onPublish,
    onRefreshCards,
    onAdjustCards
}: AdminPlayerStatusManagerProps) => {
    const sourceEntries = useMemo(
        () => hydrateEntries(resolveEntries(state), squad),
        [squad, state]
    );
    const [entries, setEntries] = useState<AdminPlayerStatusEntry[]>(sourceEntries);
    const [search, setSearch] = useState('');
    const [pickerOpen, setPickerOpen] = useState(false);
    const [editingIndex, setEditingIndex] = useState<number | null>(null);
    const [editorChanged, setEditorChanged] = useState(false);
    const [editor, setEditor] = useState<AdminPlayerStatusEntry | null>(null);

    useEffect(() => {
        setEntries(sourceEntries);
    }, [sourceEntries]);

    const squadById = useMemo(() => new Map(squad.map((player) => [String(player.id), player])), [squad]);
    const selectedIds = useMemo(() => new Set(entries.filter((entry) => entry.source === 'squad').map((entry) => entry.playerId)), [entries]);
    const filteredSquad = useMemo(() => {
        const query = normalizeName(search);
        return squad.filter((player) => !selectedIds.has(String(player.id)) && (!query || normalizeName(player.name).includes(query)));
    }, [search, selectedIds, squad]);
    const serializedEntries = JSON.stringify(entries.map(({ updatedAt: _updatedAt, ...entry }) => entry));
    const serializedSource = JSON.stringify(sourceEntries.map(({ updatedAt: _updatedAt, ...entry }) => entry));
    const dirty = serializedEntries !== serializedSource;
    const ownEntries = entries.filter((entry) => !entry.auto);
    const hiddenAuto = (state?.published || [])
        .filter((entry) => entry.auto && !entries.some((current) => current.playerId === entry.playerId))
        .map((entry) => entry.playerId);
    const latestPublishedAt = state?.lastPublishedAt
        || state?.published.reduce((latest, entry) => Math.max(latest, entry.updatedAt || 0), 0)
        || 0;
    const stale = latestPublishedAt > 0 && SESSION_STARTED_AT - latestPublishedAt > 14 * 24 * 60 * 60 * 1000;

    const openEditor = (entry: AdminPlayerStatusEntry, index: number | null) => {
        setEditingIndex(index);
        setEditor({ ...entry });
        setEditorChanged(false);
        setPickerOpen(false);
    };

    const saveEditor = () => {
        if (!editor) return;
        const { auto: _auto, ...ownEntry } = editor;
        const normalized: AdminPlayerStatusEntry = {
            ...ownEntry,
            name: editor.name.trim().replace(/\s+/g, ' '),
            detail: editor.detail.trim(),
            returnDate: editor.status === 'injured' || editor.status === 'doubtful' ? editor.returnDate.trim() : ''
        };
        if (normalized.name.length < 2) return;
        const duplicate = entries.some((entry, index) => (
            index !== editingIndex
            && (normalizeName(entry.name) === normalizeName(normalized.name)
                || (normalized.playerId && entry.source === normalized.source && entry.playerId === normalized.playerId))
        ));
        if (duplicate) return;
        setEntries((current) => editingIndex === null
            ? [...current, normalized]
            : current.map((entry, index) => index === editingIndex ? normalized : entry));
        setEditor(null);
        setEditingIndex(null);
    };

    const changeEditor = (changes: Partial<AdminPlayerStatusEntry>) => {
        setEditor((current) => current ? { ...current, ...changes } : current);
        setEditorChanged(true);
    };
    const hint = dirty || state?.draft
        ? 'Değişikliklerin henüz sitede değil.'
        : stale ? 'Liste 14 günden eski, bir kontrol et.' : 'Sitede bu liste görünüyor.';

    return (
        <>
            <AdminSection
                title="Sakat ve cezalılar"
                hint={state ? hint : undefined}
                action={(
                    <button
                        type="button"
                        disabled={busy || entries.length >= 40}
                        onClick={() => { setSearch(''); setPickerOpen(true); }}
                        className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--app-wash-strong)] pl-3 pr-4 text-sm font-bold text-[var(--app-text)] disabled:opacity-40"
                        aria-label="Oyuncu ekle"
                    >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        Ekle
                    </button>
                )}
            >
                {entries.length === 0 ? (
                    state && <p className="py-5 text-center text-sm text-[var(--app-muted)]">Listede oyuncu yok.</p>
                ) : (
                    <ul className="divide-y divide-white/5">
                        {entries.map((entry, index) => {
                            const player = entry.source === 'squad' ? squadById.get(entry.playerId) : undefined;
                            return (
                                <li key={`${entry.source}-${entry.playerId || entry.name}-${index}`} className="flex items-center gap-1">
                                    <button type="button" onClick={() => openEditor(entry, index)} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left">
                                        <PlayerAvatar player={player} name={entry.name} />
                                        <span className="min-w-0">
                                            <span className="block truncate text-[15px] font-semibold text-[var(--app-text)]">{entry.name}</span>
                                            <span className="block text-[13px] text-[var(--app-muted)]">
                                                {[
                                                    STATUS_OPTIONS.find((option) => option.value === entry.status)?.label,
                                                    entry.detail,
                                                    entry.returnDate && `Dönüş: ${entry.returnDate}`
                                                ].filter(Boolean).join(' · ')}
                                            </span>
                                            {entry.auto && <span className="block text-[13px] text-[var(--app-subtle)]">Kart sayımından geldi</span>}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setEntries((current) => current.filter((_, entryIndex) => entryIndex !== index))}
                                        className="-mr-2.5 grid h-11 w-11 shrink-0 place-items-center text-[var(--app-muted)]"
                                        aria-label={`${entry.name} listeden çıkar`}
                                    >
                                        <X className="h-[18px] w-[18px]" aria-hidden="true" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        disabled={busy || !dirty}
                        onClick={() => void onSave(ownEntries, hiddenAuto)}
                        className={ADMIN_BUTTON}
                    >Taslağı kaydet</button>
                    <AdminConfirmButton
                        label="Yayınla"
                        question="Sitedeki liste bununla değişir, bildirim gitmez."
                        confirmLabel="Evet, yayınla"
                        disabled={busy || !state}
                        className={ADMIN_PRIMARY_BUTTON}
                        onConfirm={() => void onPublish(ownEntries, hiddenAuto)}
                    />
                </div>
            </AdminSection>

            {state?.cards && onRefreshCards && onAdjustCards && (
                <AdminCardCounts
                    cards={state.cards}
                    busy={busy}
                    locked={dirty}
                    onRefresh={onRefreshCards}
                    onAdjust={onAdjustCards}
                />
            )}

            {pickerOpen && (
                <BottomSheet title="Oyuncu seç" onClose={() => setPickerOpen(false)}>
                    <div className="px-5">
                        <label className="relative block">
                            <Search className="pointer-events-none absolute left-3.5 top-3 h-5 w-5 text-[var(--app-muted)]" aria-hidden="true" />
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="İsim ara"
                                aria-label="İsim ara"
                                className={`${FIELD_CLASS} !pl-11`}
                            />
                        </label>
                        <ul className="mt-2 divide-y divide-white/5">
                            {filteredSquad.map((player) => (
                                <li key={player.id}>
                                    <button type="button" onClick={() => openEditor(createSquadEntry(player), null)} className="flex w-full items-center gap-3 py-2 text-left">
                                        <PlayerAvatar player={player} name={player.name} />
                                        <span className="min-w-0 truncate text-[15px] font-semibold text-[var(--app-text)]">{player.name}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <button type="button" onClick={() => openEditor(createManualEntry(), null)} className={`${ADMIN_BUTTON} mt-3`}>
                            Listede yok, adını yaz
                        </button>
                    </div>
                </BottomSheet>
            )}

            {editor && (
                <BottomSheet
                    title={editor.source === 'squad' ? editor.name : 'Oyuncu durumu'}
                    subtitle={editor.auto ? 'Kart sayımından geldi, değiştirirsen seninki geçerli olur' : undefined}
                    onClose={() => setEditor(null)}
                    hasDraft={editorChanged}
                >
                    <div className="space-y-5 px-5">
                        {editor.source !== 'squad' && (
                            <label className="block">
                                <span className={LABEL_CLASS}>Oyuncu</span>
                                <input value={editor.name} maxLength={80} onChange={(event) => changeEditor({ name: event.target.value })} className={FIELD_CLASS} />
                            </label>
                        )}
                        <div>
                            <p className={LABEL_CLASS}>Durum</p>
                            <Chips
                                label="Durum"
                                options={STATUS_OPTIONS}
                                value={editor.status}
                                onChange={(status) => {
                                    if (status !== editor.status) changeEditor({ status: status as AdminPlayerStatus, detail: '', returnDate: '' });
                                }}
                            />
                        </div>
                        <div>
                            <p className={LABEL_CLASS}>Sebep</p>
                            <Chips label="Hazır sebepler" options={toOptions(DESCRIPTION_PRESETS[editor.status])} value={editor.detail} onChange={(detail) => changeEditor({ detail })} />
                            <input value={editor.detail} maxLength={160} aria-label="Sebep" placeholder="Ya da kendin yaz" onChange={(event) => changeEditor({ detail: event.target.value })} className={`${FIELD_CLASS} mt-2.5`} />
                        </div>
                        {(editor.status === 'injured' || editor.status === 'doubtful') && (
                            <div>
                                <p className={LABEL_CLASS}>Ne zaman döner?</p>
                                <Chips label="Hazır dönüş zamanları" options={toOptions(RETURN_DATE_PRESETS)} value={editor.returnDate} onChange={(returnDate) => changeEditor({ returnDate })} />
                                <input value={editor.returnDate} maxLength={60} aria-label="Ne zaman döner?" placeholder="Ya da kendin yaz" onChange={(event) => changeEditor({ returnDate: event.target.value })} className={`${FIELD_CLASS} mt-2.5`} />
                            </div>
                        )}
                        <button
                            type="button"
                            disabled={editor.name.trim().length < 2}
                            onClick={saveEditor}
                            className={ADMIN_PRIMARY_BUTTON}
                        >{editingIndex === null ? 'Listeye ekle' : 'Tamam'}</button>
                    </div>
                </BottomSheet>
            )}
        </>
    );
};

export default AdminPlayerStatusManager;
