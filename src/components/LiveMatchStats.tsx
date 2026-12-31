import type { MatchStat } from '../types';

interface StatDefinition {
    label: string;
    keys: string[];
    kind: 'possession' | 'comparison';
}

const STAT_DEFINITIONS: StatDefinition[] = [
    { label: 'Topla Oynama', keys: ['possessionPct', 'possession'], kind: 'possession' },
    { label: 'Toplam Şut', keys: ['totalShots'], kind: 'comparison' },
    { label: 'İsabetli Şut', keys: ['shotsOnTarget'], kind: 'comparison' },
    { label: 'Korner', keys: ['wonCorners', 'corners'], kind: 'comparison' },
    { label: 'Faul', keys: ['foulsCommitted', 'fouls'], kind: 'comparison' },
    { label: 'Sarı Kart', keys: ['yellowCards', 'yellowCard'], kind: 'comparison' },
    { label: 'Kırmızı Kart', keys: ['redCards', 'redCard'], kind: 'comparison' },
];

const OWN_BAR = 'live-stat-own-bar bg-yellow-400';
const RIVAL_BAR = 'live-stat-rival-bar bg-slate-500';

const toNumber = (value: string): number => Number.parseFloat(String(value || '').replace(',', '.')) || 0;

interface LiveMatchStatsProps {
    stats?: MatchStat[];
    /** Fenerbahçe's side carries the site yellow. */
    fenerbahceSide?: 'home' | 'away';
}

export default function LiveMatchStats({ stats = [], fenerbahceSide = 'home' }: LiveMatchStatsProps) {
    const homeBar = fenerbahceSide === 'home' ? OWN_BAR : RIVAL_BAR;
    const awayBar = fenerbahceSide === 'home' ? RIVAL_BAR : OWN_BAR;
    const availableStats = STAT_DEFINITIONS
        .map((definition) => {
            const stat = stats.find((item) => definition.keys.includes(item.name));
            return stat ? { ...stat, displayLabel: definition.label, kind: definition.kind } : null;
        })
        .filter((stat): stat is MatchStat & { displayLabel: string; kind: StatDefinition['kind'] } => stat !== null);

    const isCardStat = (stat: MatchStat) => ['yellowCards', 'yellowCard', 'redCards', 'redCard'].includes(stat.name);
    const isZeroPair = (stat: MatchStat) => toNumber(stat.homeValue) === 0 && toNumber(stat.awayValue) === 0;
    const possession = availableStats.find((stat) => stat.kind === 'possession');
    // ESPN can return a populated array of zero placeholders when coverage is missing.
    // Require the impossible 0–0 possession pair; legitimate zero counts stay visible.
    const missingPossession = Boolean(possession && isZeroPair(possession));
    const missingCoreStats = missingPossession && availableStats.filter((stat) => !isCardStat(stat)).every(isZeroPair);
    const isRedCard = (stat: MatchStat) => ['redCards', 'redCard'].includes(stat.name);
    const orderedStats = availableStats.filter((stat) => (
        !(isRedCard(stat) && isZeroPair(stat)) && !(missingPossession && stat.kind === 'possession') && !(missingCoreStats && !isCardStat(stat))
    ));

    if (orderedStats.length === 0) {
        return (
            <div className="px-4 py-8 text-center text-sm leading-relaxed text-slate-400">
                İstatistikler sağlayıcıdan henüz gelmedi. Skor ve maç olayları gösterilmeye devam ediyor.
            </div>
        );
    }

    const possessionStat = orderedStats.find((stat) => stat.kind === 'possession');
    const comparisonStats = orderedStats.filter((stat) => stat.kind === 'comparison');

    return (
        <div className="space-y-5 pt-1">
            {(missingPossession || orderedStats.length < 3) && (
                <p className="live-data-notice rounded-lg bg-sky-400/10 px-3 py-2 text-[10px] leading-relaxed text-sky-200">
                    {missingCoreStats
                        ? 'Sağlayıcı bu maçın şut, korner, faul ve topa sahip olma verilerini paylaşmıyor. Mevcut kart bilgileri aşağıda gösteriliyor.'
                        : 'Bazı istatistikler henüz eksik. Gelen veriler aşağıda gösteriliyor.'}
                </p>
            )}

            {possessionStat && (() => {
                const homeValue = toNumber(possessionStat.homeValue);
                const awayValue = toNumber(possessionStat.awayValue);
                const total = homeValue + awayValue;
                const homeWidth = total > 0 ? (homeValue / total) * 100 : 50;

                return (
                    <div
                        className="space-y-2"
                        data-stat-kind="possession"
                        aria-label={`${possessionStat.displayLabel}: %${Math.round(homeValue)} - %${Math.round(awayValue)}`}
                    >
                        <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-2 text-base">
                            <span className="font-bold tabular-nums text-white">%{Math.round(homeValue)}</span>
                            <span className="truncate text-center text-xs font-normal text-slate-400">{possessionStat.displayLabel}</span>
                            <span className="text-right font-bold tabular-nums text-white">%{Math.round(awayValue)}</span>
                        </div>
                        <div className="live-stat-track flex h-2 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
                            <span className={`h-full ${homeBar}`} style={{ width: `${homeWidth}%` }} />
                            <span className={`h-full flex-1 ${awayBar}`} />
                        </div>
                    </div>
                );
            })()}

            <div className="space-y-5">
                {comparisonStats.map((stat) => {
                    const homeValue = toNumber(stat.homeValue);
                    const awayValue = toNumber(stat.awayValue);
                    const maximum = Math.max(homeValue, awayValue, 1);
                    const homeWidth = (homeValue / maximum) * 100;
                    const awayWidth = (awayValue / maximum) * 100;

                    return (
                        <div
                            key={stat.name}
                            className="space-y-2"
                            data-stat-kind="comparison"
                            aria-label={`${stat.displayLabel}: ${stat.homeValue} - ${stat.awayValue}`}
                        >
                            <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-2 text-base">
                                <span className="font-bold tabular-nums text-white">{stat.homeValue}</span>
                                <span className="truncate text-center text-xs font-normal text-slate-400">{stat.displayLabel}</span>
                                <span className="text-right font-bold tabular-nums text-white">{stat.awayValue}</span>
                            </div>
                            <div className="live-stat-track relative grid h-1.5 grid-cols-2 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
                                <div className="flex justify-end">
                                    <span className={`h-full ${homeBar}`} style={{ width: `${homeWidth}%` }} />
                                </div>
                                <div>
                                    <span className={`block h-full ${awayBar}`} style={{ width: `${awayWidth}%` }} />
                                </div>
                                <span className="live-stat-center-divider absolute inset-y-0 left-1/2 w-px bg-[var(--app-surface)]" />
                            </div>
                        </div>
                    );
                })}
            </div>

        </div>
    );
}
