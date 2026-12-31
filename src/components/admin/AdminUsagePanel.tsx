import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, ExternalLink, RefreshCw } from 'lucide-react';
import {
    fetchAdminFans,
    fetchAdminUsage,
    type AdminFan,
    type AdminFanDirectory,
    type AdminFanNotification,
    type AdminFanQuestion,
    type AdminUsage
} from '../../services/admin';
import { NOTIFICATION_LABELS } from '../../utils/notificationLabels';
import { formatAdminTime } from '../../utils/adminTime';
import { useShowMore } from '../../hooks/useShowMore';
import ShowMoreButton from '../ShowMoreButton';
import { AdminFanSheet, AdminNotificationSheet, AdminQuestionSheet, FanFace } from './AdminFanSheets';
import AdminPushHistory from './AdminPushHistory';
import { AdminSection } from './AdminUi';

const ANALYTICS_URL = 'https://console.firebase.google.com/project/fb-hub-ed9de/analytics';

const Metric = ({ label, value }: { label: string; value: number | string }) => (
    <div className="min-w-0">
        <p className="text-xs text-[var(--app-muted)]">{label}</p>
        <p className="text-2xl font-bold tabular-nums text-[var(--app-text)]">{value}</p>
    </div>
);

/** Rows of a closed list. */
const SHORT_LIST = 3;
const LIST_BUTTON = '-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2 text-left active:bg-[var(--app-wash)]';

type OpenSheet =
    | { type: 'fan'; fan: AdminFan }
    | { type: 'question'; question: AdminFanQuestion }
    | { type: 'notification'; option: AdminFanNotification };

const AdminUsagePanel = () => {
    const [directory, setDirectory] = useState<AdminFanDirectory | null>(null);
    const [directoryError, setDirectoryError] = useState<string | null>(null);
    const [sheet, setSheet] = useState<OpenSheet | null>(null);
    const fanList = useShowMore();
    const [usage, setUsage] = useState<AdminUsage | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        setDirectoryError(null);
        await Promise.all([
            fetchAdminUsage().then(setUsage).catch((loadError: Error) => setError(loadError.message)),
            fetchAdminFans().then(setDirectory).catch((loadError: Error) => setDirectoryError(loadError.message))
        ]);
        setLoading(false);
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const deviceCount = usage?.notifications.withDevice ?? 0;

    return (
        <>
            {error && <p role="alert" className="pt-4 text-sm font-semibold text-red-300">{error}</p>}

            <AdminSection
                title="Giriş yapanlar"
                hint={usage ? `Sayım: ${formatAdminTime(usage.generatedAt)}` : loading ? 'Sayılıyor...' : undefined}
                action={(
                    <button type="button" onClick={() => void load()} disabled={loading} className="icon-button flex" aria-label="Sayıları yenile">
                        <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                    </button>
                )}
            >
                {usage && (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-4 pt-1">
                        <Metric label="Toplam hesap" value={usage.users.truncated ? `${usage.users.total}+` : usage.users.total} />
                        <Metric label="Son 30 günde yeni" value={usage.users.new30d} />
                        <Metric label="Son 7 günde giren" value={usage.users.active7d} />
                        <Metric label="Son 30 günde giren" value={usage.users.active30d} />
                    </div>
                )}
            </AdminSection>

            <AdminSection
                title="Kayıtlı taraftarlar"
                hint={directoryError ? undefined : 'Dokununca bildirimleri, oyları ve tahminleri açılır.'}
            >
                {directoryError && <p role="alert" className="text-sm text-[var(--app-muted)]">Liste yüklenemedi. {directoryError}</p>}
                {directory && (
                    <>
                        <ul>
                            {directory.fans.slice(0, fanList.expanded ? undefined : SHORT_LIST).map((fan) => (
                                <li key={fan.id}>
                                    <button type="button" className={LIST_BUTTON} onClick={() => setSheet({ type: 'fan', fan })}>
                                        <FanFace fan={fan} />
                                        <span className="min-w-0 flex-1">
                                            <strong className="block truncate text-sm font-semibold">{fan.name}</strong>
                                            <span className="block text-xs text-[var(--app-muted)]">
                                                {[formatAdminTime(fan.lastSeenAt), fan.unnamed ? 'Google adı yok' : null, fan.hasDevice ? null : 'bildirim almıyor'].filter(Boolean).join(' · ')}
                                            </span>
                                        </span>
                                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--app-muted)]" aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                        {directory.fans.length > SHORT_LIST && <ShowMoreButton {...fanList} />}
                        {directory.truncated && fanList.expanded && (
                            <p className="text-xs text-[var(--app-muted)]">Sadece ilk {directory.fans.length} hesap burada.</p>
                        )}
                    </>
                )}
            </AdminSection>

            {directory && (
                <AdminSection title="Kim ne dedi?" hint={directory.questions.length > 0 ? 'Dokununca kimin ne seçtiği açılır.' : 'Henüz oy ya da tahmin yok.'}>
                    <ul>
                        {directory.questions.map((question) => (
                            <li key={question.id}>
                                <button type="button" className={LIST_BUTTON} onClick={() => setSheet({ type: 'question', question })}>
                                    <span className="min-w-0 flex-1">
                                        <strong className="block text-sm font-semibold">{question.title}</strong>
                                        <span className="block text-xs text-[var(--app-muted)]">{question.match || 'Anket'}</span>
                                    </span>
                                    <span className="shrink-0 text-sm font-bold tabular-nums">{question.total} kişi</span>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--app-muted)]" aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </AdminSection>
            )}

            {usage && (
                <>
                    <AdminSection title="Tahmin Ligi" hint="Kaç kişi oynuyor">
                        <table className="w-full text-sm tabular-nums">
                            <thead>
                                <tr className="text-xs text-[var(--app-muted)]">
                                    <td />
                                    <th scope="col" className="w-20 py-1 text-right font-normal">Bu ay</th>
                                    <th scope="col" className="w-20 py-1 text-right font-normal">Bu sezon</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {([
                                    ['Skor', usage.predictionLeague.scorePlayersMonth, usage.predictionLeague.scorePlayersSeason],
                                    ['İlk 11', usage.predictionLeague.xiPlayersMonth, usage.predictionLeague.xiPlayersSeason]
                                ] as const).map(([label, month, season]) => (
                                    <tr key={label}>
                                        <th scope="row" className="py-2.5 text-left font-semibold">{label}</th>
                                        <td className="text-right font-bold">{month}</td>
                                        <td className="text-right font-bold">{season}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </AdminSection>

                    <AdminSection title="Bildirimler" hint={`${deviceCount} kişi bildirim alabiliyor. Açık olanlar:`}>
                        <ul>
                            {(Object.keys(NOTIFICATION_LABELS) as AdminFanNotification[]).map((option) => {
                                const count = option === 'generalNotifications' ? usage.notifications.generalOn : usage.notifications.options[option] ?? 0;
                                return (
                                    <li key={option}>
                                        <button
                                            type="button"
                                            disabled={!directory}
                                            onClick={() => setSheet({ type: 'notification', option })}
                                            className="flex min-h-11 w-full items-center gap-3 text-left text-sm"
                                        >
                                            <span className="w-36 shrink-0 text-[var(--app-text-soft)]">{NOTIFICATION_LABELS[option]}</span>
                                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--app-wash)]">
                                                <span className="block h-full rounded-full bg-yellow-400" style={{ width: `${deviceCount > 0 ? Math.round((count / deviceCount) * 100) : 0}%` }} />
                                            </span>
                                            <span className="w-8 text-right font-bold tabular-nums">{count}</span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </AdminSection>

                    <AdminPushHistory fans={directory?.fans ?? null} />

                    <a
                        href={ANALYTICS_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="page-section flex items-center justify-between gap-3 text-sm font-semibold"
                    >
                        Ziyaretçi sayıları
                        <span className="flex items-center gap-1.5 text-xs font-normal text-[var(--app-muted)]">
                            Google’da aç
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        </span>
                    </a>
                </>
            )}

            {directory && sheet?.type === 'fan' && (
                <AdminFanSheet fan={sheet.fan} questions={directory.questions} onClose={() => setSheet(null)} />
            )}
            {directory && sheet?.type === 'question' && (
                <AdminQuestionSheet question={sheet.question} fans={directory.fans} onClose={() => setSheet(null)} />
            )}
            {directory && sheet?.type === 'notification' && (
                <AdminNotificationSheet option={sheet.option} fans={directory.fans} onClose={() => setSheet(null)} />
            )}
        </>
    );
};

export default AdminUsagePanel;
