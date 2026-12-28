import { useEffect, useState } from 'react';
import { useDataSource } from '../../contexts/dataSourceContextDef';
import { useMatchSummary } from '../../hooks/useMatchSummary';
import { useMotmResults } from '../../hooks/useMotmResults';
import { fetchRecentForm } from '../../services/api';
import type { FormMatch } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import MatchSummaryModal from '../MatchSummaryModal';
import TeamLogo from '../TeamLogo';
import SkeletonCard from './SkeletonCard';

const TABS = [
    { key: 'goals', label: 'Goller' },
    { key: 'possession', label: 'Topla oynama' }
] as const;
type Tab = typeof TABS[number]['key'];

/** Both charts are equally tall, so changing tabs moves nothing below them. */
const CHART_HEIGHT = 132;
const NUMBER_HEIGHT = 20;
const MAX_GOAL_HEIGHT = 18;
const LINE_COLOR = '#60a5fa';

const formatDay = (date: string) => new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

const GoalColumns = ({ form }: { form: FormMatch[] }) => {
    const mostScored = Math.max(...form.map(({ scored }) => scored));
    const mostConceded = Math.max(...form.map(({ conceded }) => conceded));
    const room = CHART_HEIGHT - 2 * NUMBER_HEIGHT;
    const goal = Math.min(MAX_GOAL_HEIGHT, room / Math.max(1, mostScored + mostConceded));
    const middle = NUMBER_HEIGHT + mostScored * goal + (room - (mostScored + mostConceded) * goal) / 2;

    return (
        <>
            <span className="absolute inset-x-0 h-px bg-white/20" style={{ top: middle }} />
            {form.map(({ match, scored, conceded }) => (
                <div key={match.id} className="relative flex-1 text-center text-xs font-bold leading-4 tabular-nums">
                    <div className="absolute inset-x-0 flex flex-col items-center" style={{ bottom: CHART_HEIGHT - middle }}>
                        <span className="pb-1 text-white">{scored}</span>
                        <span className="w-5 rounded-t bg-emerald-400" style={{ height: scored * goal }} />
                    </div>
                    <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: middle + 1 }}>
                        <span className="w-5 rounded-b bg-rose-400" style={{ height: conceded * goal }} />
                        <span className="pt-1 text-slate-400">{conceded}</span>
                    </div>
                </div>
            ))}
        </>
    );
};

const PossessionLine = ({ form }: { form: FormMatch[] }) => {
    const points = form.flatMap(({ match, possession }, index) => (
        possession === null ? [] : [{ id: match.id, value: possession, x: ((index + 0.5) / form.length) * 100 }]
    ));
    // Always reaches 50, so a point above the dashed line means more of the ball than the opponent.
    const low = Math.min(45, ...points.map(({ value }) => value));
    const high = Math.max(55, ...points.map(({ value }) => value));
    const y = (value: number) => 28 + ((high - value) / (high - low)) * (CHART_HEIGHT - 56);

    return (
        <>
            <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 100 ${CHART_HEIGHT}`} preserveAspectRatio="none">
                <line x1="0" x2="100" y1={y(50)} y2={y(50)} stroke="rgba(255,255,255,0.2)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
                <polyline points={points.map(({ value, x }) => `${x},${y(value)}`).join(' ')} fill="none" stroke={LINE_COLOR} strokeOpacity="0.5" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {points.map(({ id, value, x }) => (
                <div key={id} className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x}%`, top: y(value), background: LINE_COLOR }}>
                    {/* Numbers stand on the outer side, clear of the dashed line. */}
                    <span className={`absolute left-1/2 -translate-x-1/2 text-xs font-bold leading-4 tabular-nums text-white ${value < 50 ? 'top-full pt-1' : 'bottom-full pb-1'}`}>{Math.round(value)}</span>
                </div>
            ))}
        </>
    );
};

const LegendMark = ({ className, children }: { className: string; children: string }) => (
    <span className="flex items-center gap-1.5">
        <span className={className} aria-hidden="true" />
        {children}
    </span>
);

/** Goals and possession of the last six official matches, each opening its match details. */
const RecentForm = () => {
    const { modes } = useDataSource();
    const useSnapshot = modes.statistics === 'cache';
    const [form, setForm] = useState<FormMatch[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [selectedTab, setSelectedTab] = useState<Tab>('goals');
    const { openSummaryModal, closeSummaryModal, ...summary } = useMatchSummary();
    const motmResults = useMotmResults();

    useEffect(() => {
        let active = true;
        fetchRecentForm(useSnapshot).then(
            (loaded) => {
                if (!active) return;
                setForm(loaded);
                setFailed(false);
            },
            () => active && setFailed(true)
        );
        return () => {
            active = false;
        };
    }, [useSnapshot]);

    if (!form && !failed) return <SkeletonCard lines={4} />;

    const known = (form ?? []).flatMap(({ possession }) => possession ?? []);
    const tab = known.length > 0 ? selectedTab : 'goals';
    const total = (key: 'scored' | 'conceded') => (form ?? []).reduce((sum, entry) => sum + entry[key], 0);
    const average = known.length > 0 ? Math.round(known.reduce((sum, value) => sum + value, 0) / known.length) : 0;

    return (
        <section className="page-section" aria-label="Son Form">
            <h3 className="text-base font-bold text-white">Son Form</h3>
            {!form ? (
                <p className="mt-3 text-xs text-rose-300">Form verileri yüklenemedi.</p>
            ) : form.length === 0 ? (
                <p className="mt-3 text-xs text-slate-400">Form verisi henüz mevcut değil.</p>
            ) : (
                <>
                    <p className="mt-0.5 text-xs text-slate-400">
                        {tab === 'goals'
                            ? `Son ${form.length} maçta ${total('scored')} gol attık, ${total('conceded')} yedik`
                            : `Son ${known.length} maçın ortalaması %${average}`}
                    </p>
                    {known.length > 0 && (
                        <div className="mt-3 flex gap-5 border-b border-white/5">
                            {TABS.map(({ key, label }) => (
                                <button
                                    key={key}
                                    type="button"
                                    aria-pressed={tab === key}
                                    onClick={() => setSelectedTab(key)}
                                    className={`tap-area relative whitespace-nowrap pb-2 text-xs font-medium tracking-wide transition-all duration-200 ${tab === key ? 'text-yellow-300' : 'text-slate-500 hover:text-slate-400'}`}
                                >
                                    {label}
                                    {tab === key && <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-yellow-400" />}
                                </button>
                            ))}
                        </div>
                    )}
                    <div className="relative mt-3">
                        <div className="relative flex" style={{ height: CHART_HEIGHT }} aria-hidden="true">
                            {tab === 'goals' ? <GoalColumns form={form} /> : <PossessionLine form={form} />}
                        </div>
                        <ul className="mt-2 flex">
                            {form.map(({ match, scored, conceded, possession }) => {
                                const name = localizeTeamName(match.opponentTeam.shortName || match.opponentTeam.name);
                                const value = tab === 'goals' ? `${scored}-${conceded}` : possession === null ? 'topla oynama verisi yok' : `topla oynama %${Math.round(possession)}`;
                                return (
                                    <li key={match.id} className="min-w-0 flex-1">
                                        <button
                                            type="button"
                                            aria-haspopup="dialog"
                                            aria-label={`${name}, ${formatDay(match.date)}, ${value}, maç detayı`}
                                            onClick={() => void openSummaryModal(match)}
                                            className="flex w-full flex-col items-center rounded-lg py-1 before:absolute before:bottom-0 before:top-0 before:w-[16%] before:content-['']"
                                        >
                                            <TeamLogo teamId={null} name={name} logoUrl={match.opponentTeam.logo} wrapperClassName="h-7 w-7 shrink-0" />
                                            <span className="mt-1 text-[11px] text-slate-400">{formatDay(match.date)}</span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                    <div className="mt-2 flex justify-center gap-4 text-xs text-slate-400">
                        {tab === 'goals' ? (
                            <>
                                <LegendMark className="h-2 w-2 rounded-sm bg-emerald-400">Attığımız</LegendMark>
                                <LegendMark className="h-2 w-2 rounded-sm bg-rose-400">Yediğimiz</LegendMark>
                            </>
                        ) : (
                            <LegendMark className="w-4 border-t border-dashed border-white/40">%50 çizgisi</LegendMark>
                        )}
                    </div>
                    {tab === 'possession' && known.length < form.length && (
                        <p className="mt-2 text-center text-xs text-slate-500">Bazı maçlarda topla oynama verisi yok.</p>
                    )}
                </>
            )}
            <MatchSummaryModal
                {...summary}
                motmResult={summary.activeSummaryMatch ? motmResults[String(summary.activeSummaryMatch.id)] : null}
                onClose={closeSummaryModal}
            />
        </section>
    );
};

export default RecentForm;
