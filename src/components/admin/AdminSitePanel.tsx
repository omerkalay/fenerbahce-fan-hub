import { RefreshCw } from 'lucide-react';
import type { AdminOverview } from '../../services/admin';
import type { DataSourceMode, DataSourceResource } from '../../types';
import { formatAdminTime } from '../../utils/adminTime';
import { DATA_RESOURCE_LABELS } from '../../utils/dataResources';
import type { SeasonOption } from '../../utils/seasons';
import SeasonSelector from '../SeasonSelector';
import { ADMIN_BUTTON, AdminSection, AdminSwitch } from './AdminUi';

interface AdminSitePanelProps {
    overview: AdminOverview | null;
    whiteKitEnabled: boolean;
    seasonStartYear: number;
    seasonOptions: SeasonOption[];
    busy: boolean;
    onSeasonChange: (seasonStartYear: number) => void;
    onWhiteKitChange: (enabled: boolean) => void;
    onSourceChange: (resource: DataSourceResource, mode: DataSourceMode) => void;
    onRefresh: (resource: DataSourceResource | 'all') => void;
}

interface ServiceRow {
    label: string;
    hint: string;
    time: string | null;
    problem: string | null;
}

const SOURCE_MODES: Array<{ id: DataSourceMode; label: string }> = [
    { id: 'espn', label: 'Canlı' },
    { id: 'cache', label: 'Kayıtlı' }
];

const listServices = (overview: AdminOverview): ServiceRow[] => {
    const scheduled = (label: string, hint: string, key: string): ServiceRow => {
        const record = overview.health[key];
        return {
            label,
            hint,
            time: formatAdminTime(record?.lastRunAt),
            problem: record?.status === 'error' ? 'Hata verdi' : null
        };
    };
    const sofascore = overview.health.sofascore;
    const quota = sofascore?.quota as { limit?: number; remaining?: number } | undefined;
    const hasQuota = typeof quota?.limit === 'number' && typeof quota?.remaining === 'number';
    const failing = (Number(sofascore?.lastFailureAt) || 0) > (Number(sofascore?.lastSuccessAt) || 0);

    return [
        scheduled('Sabah güncellemesi', 'Her gün 06:00’da fikstür ve kadro yenilenir', 'dailyDataRefresh'),
        scheduled('Canlı maç', 'Maç günü skor ve olaylar gelir', 'liveMatchScheduler'),
        scheduled('Bildirimler', 'Maç hatırlatmaları gider', 'notificationScheduler'),
        scheduled('İlk 11', 'Maça yakın kadro aranır', 'lineupAutomation'),
        {
            label: 'SofaScore',
            hint: hasQuota ? `${quota?.limit} sorgu hakkından ${quota?.remaining} kaldı` : 'Fikstür ve oyuncular buradan gelir',
            time: formatAdminTime(sofascore?.lastSuccessAt),
            problem: failing ? 'Cevap vermiyor' : null
        },
        {
            label: 'Avrupa Yolculuğu',
            hint: 'Avrupa maçları ve tur bilgisi',
            time: formatAdminTime(overview.uefaJourney?.lastUpdate),
            problem: overview.uefaJourney?.stale ? 'Bilgi eski' : null
        }
    ];
};

/** How the site is doing, the white theme switch and where match data comes from. */
const AdminSitePanel = ({
    overview,
    whiteKitEnabled,
    seasonStartYear,
    seasonOptions,
    busy,
    onSeasonChange,
    onWhiteKitChange,
    onSourceChange,
    onRefresh
}: AdminSitePanelProps) => {
    const services = overview ? listServices(overview) : [];
    const alerts = overview?.healthAlerts;
    const activeAlerts = alerts?.active || [];
    const hasProblem = activeAlerts.length > 0 || services.some((service) => service.problem);
    const receivesAlerts = Boolean(alerts?.recipientRegistered && alerts?.deviceReady);

    return (
        <>
            {overview && (
                <section className="page-section !border-t-0">
                    <p className="flex items-center gap-2.5 text-xl font-bold text-[var(--app-text)]">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${hasProblem ? 'bg-yellow-400' : 'bg-emerald-400'}`} aria-hidden="true" />
                        {hasProblem ? 'Bakman gereken bir şey var' : 'Her şey yolunda'}
                    </p>
                    {activeAlerts.map((alert) => (
                        <div key={alert.key} className="mt-3">
                            <p className="text-sm font-semibold text-[var(--app-text)]">{alert.title}</p>
                            <p className="mt-0.5 text-[13px] text-[var(--app-muted)]">{alert.body}</p>
                        </div>
                    ))}
                    <p className="mt-2 text-[13px] text-[var(--app-muted)]">
                        {receivesAlerts
                            ? 'Sorun çıkarsa telefonuna bildirim gelir.'
                            : 'Sorun çıkınca haber almak için Ayarlar’dan bildirimleri aç.'}
                    </p>
                </section>
            )}

            {overview && (
                <AdminSection title="Neler çalışıyor">
                    <ul className="divide-y divide-white/5">
                        {services.map((service) => (
                            <li key={service.label} className="flex items-center gap-3 py-2.5">
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold text-[var(--app-text)]">{service.label}</span>
                                    <span className="block text-[13px] text-[var(--app-muted)]">{service.hint}</span>
                                </span>
                                <span className="shrink-0 text-right text-[13px] text-[var(--app-text-soft)]">
                                    {service.problem && <span className="block font-semibold text-[var(--app-accent-ink)]">{service.problem}</span>}
                                    {service.time || 'henüz yok'}
                                </span>
                            </li>
                        ))}
                    </ul>
                </AdminSection>
            )}

            <AdminSection title="Görünüm">
                <AdminSwitch
                    label="Beyaz Forma"
                    hint="Açarsan herkes Ayarlar’dan beyaz temayı seçebilir"
                    checked={whiteKitEnabled}
                    disabled={busy}
                    onChange={onWhiteKitChange}
                />
            </AdminSection>

            <AdminSection
                title="Maç bilgileri"
                hint="Canlı, bilgiyi ESPN’den alır. ESPN bozulursa Kayıtlı’yı seç, site son kaydı gösterir."
            >
                <SeasonSelector value={seasonStartYear} options={seasonOptions} onChange={onSeasonChange} className="my-3" />
                <ul className="divide-y divide-white/5">
                    {(Object.keys(DATA_RESOURCE_LABELS) as DataSourceResource[]).map((resource) => {
                        const mode = overview?.dataSources?.modes?.[resource] || 'espn';
                        const snapshot = overview?.dataSources?.snapshots?.[String(seasonStartYear)]?.[resource];
                        const isSaved = Boolean(snapshot?.data);
                        return (
                            <li key={resource} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2.5">
                                <span className="min-w-[8rem] flex-1">
                                    <span className="block text-sm font-semibold text-[var(--app-text)]">{DATA_RESOURCE_LABELS[resource]}</span>
                                    <span className="block text-[13px] text-[var(--app-muted)]">
                                        {isSaved ? `Kayıt: ${formatAdminTime(snapshot?.fetchedAt) || 'henüz yok'}` : 'Bu sezonun kaydı yok'}
                                    </span>
                                    {snapshot?.status === 'error' && (
                                        <span className="block text-[13px] text-[var(--app-accent-ink)]">Son yenileme olmadı</span>
                                    )}
                                </span>
                                <span className="flex rounded-full bg-[var(--app-wash)] p-0.5" role="group" aria-label={`${DATA_RESOURCE_LABELS[resource]} kaynağı`}>
                                    {SOURCE_MODES.map(({ id, label }) => (
                                        <button
                                            key={id}
                                            type="button"
                                            aria-pressed={mode === id}
                                            disabled={busy || (id === 'cache' && !isSaved)}
                                            onClick={() => onSourceChange(resource, id)}
                                            className={`h-9 rounded-full px-3 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${mode === id ? 'bg-yellow-400 text-slate-950' : 'text-[var(--app-muted)]'}`}
                                        >{label}</button>
                                    ))}
                                </span>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => onRefresh(resource)}
                                    className="icon-button flex"
                                    aria-label={`${DATA_RESOURCE_LABELS[resource]} kaydını yenile`}
                                >
                                    <RefreshCw className="h-[18px] w-[18px]" aria-hidden="true" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
                <button type="button" disabled={busy} onClick={() => onRefresh('all')} className={`${ADMIN_BUTTON} mt-3`}>
                    Hepsini yenile
                </button>
            </AdminSection>

            <p className="py-4 text-center text-[13px] text-[var(--app-subtle)]">Sürüm {__APP_VERSION__}</p>
        </>
    );
};

export default AdminSitePanel;
