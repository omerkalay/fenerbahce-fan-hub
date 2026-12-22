import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { fetchAdminUsage, type AdminUsage, type AdminUsageNotificationOption } from '../../services/admin';

const NOTIFICATION_OPTION_LABELS: Record<AdminUsageNotificationOption, string> = {
    threeHours: '3 saat kala',
    oneHour: '1 saat kala',
    thirtyMinutes: '30 dk kala',
    fifteenMinutes: '15 dk kala',
    dailyCheck: 'Sabah maç kontrolü',
    predictionReminder: 'Tahmin hatırlatması',
    liveGoals: 'Goller',
    liveMatchEvents: 'Başlangıç / devre / son',
    shares: 'Paylaşımlar'
};

const ANALYTICS_URL = 'https://console.firebase.google.com/project/fb-hub-ed9de/analytics';

const formatTime = (value: number) => new Date(value).toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul'
});

const Metric = ({ label, value, hint }: { label: string; value: number | string; hint?: string }) => (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>
        <p className="mt-1 text-xl font-black text-white tabular-nums">{value}</p>
        {hint && <p className="mt-0.5 text-[10px] text-slate-500">{hint}</p>}
    </div>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
    <section className="space-y-2">
        <p className="text-xs font-black uppercase tracking-wide text-yellow-300/90">{title}</p>
        {children}
    </section>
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
        <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-slate-400">
                    {usage ? `Veritabanındaki sayılar · ${formatTime(usage.generatedAt)}` : 'Veritabanındaki sayılar'}
                </p>
                <button
                    type="button"
                    onClick={() => void load()}
                    disabled={loading}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-200 disabled:opacity-40"
                >
                    {loading ? 'Yükleniyor…' : 'Yenile'}
                </button>
            </div>

            {error && (
                <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">{error}</div>
            )}

            {usage && (
                <>
                    <Section title="Giriş yapanlar">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Metric label="Toplam hesap" value={usage.users.total} hint={usage.users.truncated ? 'ilk 20.000 hesap' : undefined} />
                            <Metric label="Son 7 gün aktif" value={usage.users.active7d} />
                            <Metric label="Son 30 gün aktif" value={usage.users.active30d} />
                            <Metric label="Son 30 gün yeni" value={usage.users.new30d} />
                        </div>
                    </Section>

                    <Section title="Bildirimler">
                        <div className="grid grid-cols-2 gap-3">
                            <Metric label="Kayıtlı cihaz" value={deviceCount} />
                            <Metric label="Genel bildirim açık" value={usage.notifications.generalOn} />
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                            <div className="space-y-2">
                                {(Object.keys(NOTIFICATION_OPTION_LABELS) as AdminUsageNotificationOption[]).map((key) => {
                                    const count = usage.notifications.options[key] ?? 0;
                                    const percent = deviceCount > 0 ? Math.round((count / deviceCount) * 100) : 0;
                                    return (
                                        <div key={key} className="flex items-center gap-3 text-xs">
                                            <span className="w-32 shrink-0 text-slate-300">{NOTIFICATION_OPTION_LABELS[key]}</span>
                                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                                                <span className="block h-full rounded-full bg-yellow-400" style={{ width: `${percent}%` }} />
                                            </span>
                                            <span className="w-8 text-right font-bold text-white tabular-nums">{count}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </Section>

                    <Section title={usage.nextMatch ? `Sıradaki maç · ${usage.nextMatch.homeTeam} - ${usage.nextMatch.awayTeam}` : 'Sıradaki maç'}>
                        {usage.nextMatch ? (
                            <div className="grid grid-cols-3 gap-3">
                                <Metric label="Skor tahmini" value={usage.nextMatch.scorePredictions} />
                                <Metric label="İlk 11 tahmini" value={usage.nextMatch.xiPredictions} />
                                <Metric label="Kim kazanır oyu" value={usage.nextMatch.pollVotes} />
                            </div>
                        ) : (
                            <p className="text-xs text-slate-500">Sıradaki maç cache’te yok.</p>
                        )}
                    </Section>

                    <Section title="Tahmin Ligi">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Metric label="Skor · sezon" value={usage.predictionLeague.scorePlayersSeason} hint="oyuncu" />
                            <Metric label="İlk 11 · sezon" value={usage.predictionLeague.xiPlayersSeason} hint="oyuncu" />
                            <Metric label="Skor · bu ay" value={usage.predictionLeague.scorePlayersMonth} hint="oyuncu" />
                            <Metric label="İlk 11 · bu ay" value={usage.predictionLeague.xiPlayersMonth} hint="oyuncu" />
                        </div>
                        {usage.motm && (
                            <Metric label="Son Maçın Oyuncusu oylaması" value={usage.motm.votes} hint="oy" />
                        )}
                    </Section>

                    <p className="text-[11px] text-slate-500">
                        Ziyaretçi, sayfa görüntüleme ve cihaz dağılımı için{' '}
                        <a href={ANALYTICS_URL} target="_blank" rel="noreferrer" className="font-bold text-yellow-300 underline-offset-2 hover:underline">
                            Firebase Analytics
                        </a>
                        .
                    </p>
                </>
            )}
        </div>
    );
};

export default AdminUsagePanel;
