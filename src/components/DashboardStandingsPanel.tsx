import { useEffect, useMemo, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import LiveScore from './LiveScore';
import { fetchUefaJourneySummary } from '../services/api';
import { useTheme } from '../contexts/themeContextDef';
import { useStandings } from '../hooks/useStandings';
import { resolveTeamCrest } from '../theme/teamCrest';
import { localizeTeamName } from '../utils/localize';
import { isFenerbahceRow, rowsAroundFenerbahce } from '../utils/standings';
import type { LiveStandings, UefaJourneySummary } from '../types';

type StandingsLeague = 'superlig' | 'uefa';

interface DashboardStandingsPanelProps {
    onOpen: (league: StandingsLeague) => void;
    seasonStartYear: number;
    /** The table with today's running scores, while league matches are on. */
    liveStandings?: LiveStandings | null;
    className?: string;
}

const COLUMNS = 'grid grid-cols-[1.25rem_1.5rem_minmax(0,1fr)_1.75rem_2.25rem_2rem] items-center gap-x-2';
const ROW_BUTTON = 'block w-full rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400';

const DashboardStandingsPanel: React.FC<DashboardStandingsPanelProps> = ({
    onOpen,
    seasonStartYear,
    liveStandings = null,
    className = ''
}) => {
    const { theme } = useTheme();
    const [uefaSummary, setUefaSummary] = useState<UefaJourneySummary | null>(null);
    const { rows, loading } = useStandings('superlig', seasonStartYear);
    const nearby = useMemo(() => rowsAroundFenerbahce(liveStandings?.rows ?? rows), [liveStandings, rows]);

    useEffect(() => {
        let cancelled = false;
        fetchUefaJourneySummary(seasonStartYear).then((summary) => {
            if (!cancelled) setUefaSummary(summary);
        });
        return () => { cancelled = true; };
    }, [seasonStartYear]);

    const uefaTitle = uefaSummary?.competitionName
        ? uefaSummary.title
        : 'Avrupa Yolculuğu';
    const uefaSubtitle = [
        uefaSummary?.competitionName ? null : uefaSummary?.qualifierName?.replace(/^UEFA\s+/i, ''),
        uefaSummary?.phaseLabel
    ].filter(Boolean).join(' · ');

    return (
        <section className={`page-section ${className}`} aria-label="Lig ve Avrupa">
            <button type="button" onClick={() => onOpen('superlig')} aria-label="Süper Lig puan durumunu aç" className={ROW_BUTTON}>
                <span className="flex items-center justify-between gap-3">
                    <span role="heading" aria-level={3} className="text-base font-bold text-white">
                        Süper Lig
                        {liveStandings?.live && <span className="ml-2 text-xs font-medium text-slate-400">şu anki skorlarla</span>}
                    </span>
                    <Maximize2 className="h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden="true" />
                </span>
                {nearby.length > 0 ? (
                    <span className="mt-2 block">
                        <span className={`${COLUMNS} text-center text-[11px] text-slate-500`}>
                            <span className="col-span-3" />
                            <span>O</span><span>AV</span><span>P</span>
                        </span>
                        {nearby.map((row) => {
                            const isFener = isFenerbahceRow(row);
                            const crest = resolveTeamCrest({ theme, defaultSrc: row.team.logo, teamName: row.team.name, isFenerbahce: isFener });
                            return (
                                <span
                                    key={row.team.id}
                                    data-testid="mini-standings-row"
                                    className={`${COLUMNS} border-b border-white/5 py-2 text-center text-sm tabular-nums last:border-0 ${isFener ? 'font-bold text-yellow-400' : 'text-slate-300'}`}
                                >
                                    <span className={isFener ? '' : 'text-slate-500'}>{row.rank}</span>
                                    {crest ? <img src={crest} alt="" className="h-6 w-6 object-contain" loading="lazy" /> : <span />}
                                    <span className="flex min-w-0 items-baseline gap-2 text-left">
                                        <span className="truncate">{localizeTeamName(row.team.name)}</span>
                                        <LiveScore score={liveStandings?.scores[row.team.id]} />
                                    </span>
                                    <span className={isFener ? '' : 'text-slate-400'}>{row.matches}</span>
                                    <span className={isFener ? '' : 'text-slate-400'}>{row.goalDiff > 0 ? '+' : ''}{row.goalDiff}</span>
                                    <span className={`font-bold ${isFener ? '' : 'text-white'}`}>{row.points}</span>
                                </span>
                            );
                        })}
                    </span>
                ) : loading ? (
                    <span className="mt-2 block h-[13rem] animate-pulse rounded-xl bg-white/5" />
                ) : (
                    <span className="mt-1 block text-xs text-slate-400">Puan durumunu görmek için dokun.</span>
                )}
            </button>

            <div className="mb-4 mt-3 border-t border-white/10" />
            <button type="button" onClick={() => onOpen('uefa')} className={ROW_BUTTON}>
                <span className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                        <span className="block truncate text-base font-bold text-white">{uefaTitle}</span>
                        {uefaSubtitle && <span className="mt-0.5 block truncate text-xs text-slate-400">{uefaSubtitle}</span>}
                    </span>
                    <Maximize2 className="h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden="true" />
                </span>
            </button>
        </section>
    );
};

export default DashboardStandingsPanel;
