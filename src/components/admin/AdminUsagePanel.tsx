import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { fetchAdminUsage, type AdminUsage, type AdminUsageNotificationOption } from '../../services/admin';
import { formatAdminTime } from '../../utils/adminTime';
import { AdminSection } from './AdminUi';

const NOTIFICATION_OPTION_LABELS: Record<AdminUsageNotificationOption, string> = {
    threeHours: 'Maça 3 saat kala',
    oneHour: 'Maça 1 saat kala',
    thirtyMinutes: 'Maça 30 dk kala',
    fifteenMinutes: 'Maça 15 dk kala',
    dailyCheck: 'Sabah maç kontrolü',
    predictionReminder: 'Tahmin hatırlatması',
    liveGoals: 'Goller',
    liveMatchEvents: 'Maç başı ve sonu',
    redCards: 'Kırmızı kart',
    predictionResult: 'Tahmin sonucu',
    squadNews: 'Ceza ve sakatlık',
    transfers: 'Transferler',
    rivalDrops: 'Rakip puan kaybı',
    shares: 'Paylaşımlar',
    nationalGoals: 'Milli maçta golümüz'
};

const ANALYTICS_URL = 'https://console.firebase.google.com/project/fb-hub-ed9de/analytics';

const Metric = ({ label, value }: { label: string; value: number | string }) => (
    <div className="min-w-0">
        <p className="text-[13px] text-[var(--app-muted)]">{label}</p>
        <p className="text-2xl font-bold tabular-nums text-[var(--app-text)]">{value}</p>
    </div>
);

const AdminUsagePanel = () => {
    const [usage, setUsage] = useState<AdminUsage | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setUsage(await fetchAdminUsage());
        } catch (loadError) {
            setError((loadError as Error).message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const deviceCount = usage?.notifications.withDevice ?? 0;

    return (
        <>
            {error && <p role="alert" className="pt-4 text-[13px] font-semibold text-red-300">{error}</p>}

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

            {usage && (
                <>
                    <AdminSection
                        title={usage.nextMatch ? `${usage.nextMatch.homeTeam} - ${usage.nextMatch.awayTeam}` : 'Sıradaki maç'}
                        hint={usage.nextMatch ? 'Sıradaki maça katılanlar' : 'Sıradaki maç henüz belli değil.'}
                    >
                        {usage.nextMatch && (
                            <div className="grid grid-cols-3 gap-4 pt-1">
                                <Metric label="Skor tahmini" value={usage.nextMatch.scorePredictions} />
                                <Metric label="İlk 11 tahmini" value={usage.nextMatch.xiPredictions} />
                                <Metric label="Kim kazanır" value={usage.nextMatch.pollVotes} />
                            </div>
                        )}
                        {usage.motm && (
                            <p className="mt-3 text-[13px] text-[var(--app-muted)]">Son maçın oyuncusu için {usage.motm.votes} oy verildi.</p>
                        )}
                    </AdminSection>

                    <AdminSection title="Tahmin Ligi" hint="Kaç kişi oynuyor">
                        <table className="w-full text-sm tabular-nums">
                            <thead>
                                <tr className="text-[13px] text-[var(--app-muted)]">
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
                        <ul className="space-y-3 pt-1">
                            {([
                                ['Önemli duyurular', usage.notifications.generalOn],
                                ...(Object.keys(NOTIFICATION_OPTION_LABELS) as AdminUsageNotificationOption[])
                                    .map((key) => [NOTIFICATION_OPTION_LABELS[key], usage.notifications.options[key] ?? 0] as const)
                            ] as const).map(([label, count]) => (
                                <li key={label} className="flex items-center gap-3 text-sm">
                                    <span className="w-36 shrink-0 text-[var(--app-text-soft)]">{label}</span>
                                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--app-wash)]">
                                        <span className="block h-full rounded-full bg-yellow-400" style={{ width: `${deviceCount > 0 ? Math.round((count / deviceCount) * 100) : 0}%` }} />
                                    </span>
                                    <span className="w-8 text-right font-bold tabular-nums">{count}</span>
                                </li>
                            ))}
                        </ul>
                    </AdminSection>

                    <a
                        href={ANALYTICS_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="page-section flex items-center justify-between gap-3 text-sm font-semibold"
                    >
                        Ziyaretçi sayıları
                        <span className="flex items-center gap-1.5 text-[13px] font-normal text-[var(--app-muted)]">
                            Google’da aç
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        </span>
                    </a>
                </>
            )}
        </>
    );
};

export default AdminUsagePanel;
