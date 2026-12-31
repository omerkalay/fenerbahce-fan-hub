import { useEffect, useMemo, useState } from 'react';
import { useStandings } from '../../hooks/useStandings';
import { FENERBAHCE_ESPN_ID, fetchPointsRun } from '../../services/api';
import { formatSeasonLabel, getCurrentSeasonStartYear } from '../../utils/seasons';
import PillSelect from '../PillSelect';
import SkeletonCard from './SkeletonCard';

const RIVAL = 'rival';
const PAST_SEASONS = 4;

const W = 358;
const H = 190;
const LEFT = 26;
const RIGHT = 12;
const TOP = 14;
const BOTTOM = 24;

interface RaceRuns {
    /** Set when the other line is another team instead of an earlier season. */
    rivalName: string | null;
    season: string;
    own: number[];
    other: number[];
}

const PointsRaceChart = ({ own, other, label }: { own: number[]; other: number[]; label: string }) => {
    const lastMatch = Math.max(own.length, other.length) - 1;
    const highest = Math.max(...own, ...other);
    const step = highest > 50 ? 25 : highest > 20 ? 15 : 5;
    const top = Math.ceil(highest / step) * step;
    const shared = Math.min(own.length, other.length) - 1;

    const x = (match: number) => LEFT + (match / lastMatch) * (W - LEFT - RIGHT);
    const y = (points: number) => H - BOTTOM - (points / top) * (H - TOP - BOTTOM);
    const path = (run: number[]) => run.map((points, match) => `${match ? 'L' : 'M'}${x(match).toFixed(1)} ${y(points).toFixed(1)}`).join('');

    const matchStep = lastMatch > 20 ? 10 : lastMatch > 8 ? 5 : 2;
    const matchTicks = [
        ...Array.from({ length: Math.floor(lastMatch / matchStep) }, (_, index) => (index + 1) * matchStep)
            .filter((match) => lastMatch - match >= matchStep * 0.7),
        lastMatch
    ];

    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label={label}>
            {Array.from({ length: top / step }, (_, index) => (index + 1) * step).map((points) => (
                <g key={points}>
                    <line x1={LEFT} x2={W - RIGHT} y1={y(points)} y2={y(points)} stroke="var(--app-border)" />
                    <text x={LEFT - 6} y={y(points) + 4} textAnchor="end" fontSize="0.6875rem" fill="var(--app-muted)">{points}</text>
                </g>
            ))}
            <line x1={LEFT} x2={W - RIGHT} y1={y(0)} y2={y(0)} stroke="var(--app-muted)" strokeOpacity="0.4" />
            <line x1={x(shared)} x2={x(shared)} y1={y(other[shared])} y2={y(own[shared])} stroke="var(--app-muted)" strokeDasharray="2 3" />
            <path d={path(other)} fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            <path d={path(own)} fill="none" stroke="#facc15" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x(shared)} cy={y(other[shared])} r="4.5" fill="#94a3b8" stroke="var(--app-surface)" strokeWidth="2" />
            <circle cx={x(shared)} cy={y(own[shared])} r="5" fill="#facc15" stroke="var(--app-surface)" strokeWidth="2" />
            {matchTicks.map((match) => (
                <text key={match} x={x(match)} y={H - 6} textAnchor={match === lastMatch ? 'end' : 'middle'} fontSize="0.6875rem" fill="var(--app-muted)">{match}. maç</text>
            ))}
        </svg>
    );
};

/** This season's league points next to an earlier season or the league leader (second place when we lead), after the same number of matches. */
const PointsRace = () => {
    const season = getCurrentSeasonStartYear();
    const pastSeasons = useMemo(() => Array.from({ length: PAST_SEASONS }, (_, index) => season - index - 1), [season]);
    const [choice, setChoice] = useState(String(season - 1));
    const [runs, setRuns] = useState<RaceRuns | null>(null);
    const [failed, setFailed] = useState(false);

    const { rows, loading: tableLoading } = useStandings('superlig', season);
    const ranked = rows.filter((row) => row.rank > 0).sort((left, right) => left.rank - right.rank);
    const rival = ranked.find((row) => row.team.id !== FENERBAHCE_ESPN_ID)?.team;
    const leading = ranked[0]?.team.id === FENERBAHCE_ESPN_ID;
    const rivalId = rival?.id;
    const rivalName = rival?.name;

    useEffect(() => {
        let cancelled = false;
        const againstRival = choice === RIVAL;
        setFailed(againstRival && !rivalId && !tableLoading);
        if (againstRival && !rivalId) return;
        Promise.all([
            fetchPointsRun(FENERBAHCE_ESPN_ID, season),
            againstRival ? fetchPointsRun(rivalId!, season) : fetchPointsRun(FENERBAHCE_ESPN_ID, Number(choice))
        ]).then(([own, other]) => {
            if (!cancelled) setRuns({ rivalName: againstRival ? rivalName ?? null : null, season: choice, own, other });
        }).catch(() => {
            if (!cancelled) setFailed(true);
        });
        return () => { cancelled = true; };
    }, [season, choice, rivalId, rivalName, tableLoading]);

    if (!runs && !failed) return <SkeletonCard lines={4} />;
    // Nothing to compare until the first league match of the season is over.
    if (runs && runs.own.length < 2) return null;

    // While another choice loads, the drawn lines keep the name they belong to.
    const shownName = runs ? runs.rivalName ?? formatSeasonLabel(Number(runs.season)) : '';
    const played = runs ? Math.min(runs.own.length, runs.other.length) - 1 : 0;
    const ready = runs && !failed && played > 0;
    const gap = ready ? runs.own[played] - runs.other[played] : 0;
    const headline = gap === 0 ? 'Puanlar eşit' : `${Math.abs(gap)} puan ${gap < 0 ? 'geride' : 'önde'}`;
    const detail = ready
        ? `${played} maç sonunda ${runs.own[played]} puan, ${runs.rivalName ? shownName : `${shownName} sezonunda`} ${runs.other[played]}`
        : '';

    return (
        <section className="page-section" aria-label="Puan yarışı">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white">Puan Yarışı</h3>
                <PillSelect label="Karşılaştır" value={choice} onChange={setChoice} className="shrink-0">
                    {pastSeasons.map((year) => <option key={year} value={year}>{formatSeasonLabel(year)}</option>)}
                    <option value={RIVAL}>{leading ? '2. sıradaki' : 'Lider'}</option>
                </PillSelect>
            </div>
            {ready ? (
                <>
                    <p className="mt-2 text-sm font-semibold text-white">{headline}</p>
                    <p className="mt-0.5 text-xs text-slate-400">{detail}</p>
                    <PointsRaceChart own={runs.own} other={runs.other} label={`${headline}. ${detail}`} />
                    <div className="mt-2 flex gap-5 text-xs text-slate-300">
                        <span className="flex items-center gap-2"><span className="h-[3px] w-4 rounded bg-yellow-400" />{runs.rivalName ? 'Fenerbahçe' : 'Bu sezon'}</span>
                        <span className="flex items-center gap-2"><span className="h-[3px] w-4 rounded bg-slate-400" />{shownName}</span>
                    </div>
                </>
            ) : (
                <p className={`mt-3 text-xs ${failed ? 'text-rose-300' : 'text-slate-400'}`}>
                    {failed ? 'Puan yarışı yüklenemedi.' : 'Bu seçim için puan verisi yok.'}
                </p>
            )}
        </section>
    );
};

export default PointsRace;
