import { useRef, useState, type MouseEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEuropeanGoals } from '../../hooks/useEuropeanGoals';
import type { EuropeanGoal, EuropeanGoalMatch } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { localizePlayerName } from '../../utils/playerDisplay';
import { findNearestSpot, PITCH, toPitch } from '../../utils/shotPitch';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import PitchLines from '../PitchLines';
import SectionTabs from '../SectionTabs';
import TeamLogo from '../TeamLogo';

const BODY = { left: 'sol ayakla', right: 'sağ ayakla', head: 'kafayla' };
const BOX = { depth: 16.5, left: 13.84, right: 54.16 };

type Side = 'own' | 'opponent';
const SIDES: Array<{ id: Side; label: string }> = [
    { id: 'own', label: 'Attığımız' },
    { id: 'opponent', label: 'Yediğimiz' }
];

interface Goal extends EuropeanGoal {
    match: EuropeanGoalMatch;
}

const describeGoal = ({ isPenalty, isFreeKick, body }: EuropeanGoal) => {
    if (isPenalty) return 'penaltı';
    if (isFreeKick) return 'serbest vuruş';
    return body ? BODY[body] : null;
};

const isFromOutsideBox = ({ x, y }: EuropeanGoal) => {
    const { cx, cy } = toPitch(x, y);
    return cy > BOX.depth || cx < BOX.left || cx > BOX.right;
};

/** One side's goals on the pitch, with the picked one described below. */
const GoalSide = ({ isOwn, goals, scored }: { isOwn: boolean; goals: Goal[]; scored: number }) => {
    const [picked, setPicked] = useState<number | null>(null);
    const index = Math.min(picked ?? goals.length - 1, goals.length - 1);
    const active = goals[index];
    const spot = active && toPitch(active.x, active.y);
    const end = active?.endX != null && active.endY != null ? toPitch(active.endX, active.endY) : null;
    const color = isOwn ? 'var(--app-accent)' : 'var(--app-text-soft)';
    const missing = scored - goals.length;
    const facts: Array<[string, number]> = [
        ['Sol ayak', goals.filter((goal) => goal.body === 'left').length],
        ['Sağ ayak', goals.filter((goal) => goal.body === 'right').length],
        ['Kafa', goals.filter((goal) => goal.body === 'head').length],
        ['Ceza sahası dışı', goals.filter(isFromOutsideBox).length]
    ];

    const pickNearest = (event: MouseEvent<SVGSVGElement>) => {
        const nearest = findNearestSpot(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY, goals);
        if (nearest >= 0) setPicked(nearest);
    };

    return (
        <>
            <svg
                viewBox={`0 ${-PITCH.net} ${PITCH.width} ${PITCH.depth + PITCH.net}`}
                className="mx-auto mt-4 block w-full max-w-[560px] cursor-pointer"
                onClick={pickNearest}
                role="img"
                aria-label={`${isOwn ? 'Attığımız' : 'Yediğimiz'} ${goals.length} gol`}
            >
                <PitchLines />
                {spot && end && <line x1={spot.cx} y1={spot.cy} x2={end.cx} y2={end.cy} stroke={color} strokeOpacity={0.6} strokeWidth={0.3} />}
                {goals.map((goal, order) => (
                    <circle key={`${goal.match.id}-${order}`} {...toPitch(goal.x, goal.y)} r={1.35} fill={color} stroke="var(--app-surface)" strokeWidth={0.4} />
                ))}
                {spot && <circle cx={spot.cx} cy={spot.cy} r={2.1} fill="none" stroke="var(--app-text)" strokeWidth={0.3} />}
            </svg>

            {active ? (
                <div className="mx-auto flex max-w-[560px] items-center border-y border-white/[0.07] py-1">
                    <button type="button" className="icon-button" aria-label="Önceki gol" disabled={index === 0} onClick={() => setPicked(index - 1)}>
                        <ChevronLeft className={`h-5 w-5 ${index === 0 ? 'opacity-30' : ''}`} aria-hidden="true" />
                    </button>
                    <div className="flex min-w-0 flex-1 items-center justify-center gap-3 py-1.5" aria-live="polite">
                        <TeamLogo teamId={null} name={localizeTeamName(active.match.opponentName)} logoUrl={buildEspnTeamLogoUrl(active.match.opponentId)} wrapperClassName="h-8 w-8 shrink-0" />
                        <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-white">
                                {localizePlayerName(active.player)} <span className="font-normal tabular-nums text-slate-400">{active.clock}</span>
                            </p>
                            <p className="mt-0.5 text-xs text-slate-400">
                                {localizeTeamName(active.match.opponentName)} {active.match.isHome ? 'evde' : 'deplasmanda'} {active.match.fenerbahceScore}-{active.match.opponentScore}
                                {describeGoal(active) && `, ${describeGoal(active)}`}
                            </p>
                        </div>
                    </div>
                    <button type="button" className="icon-button" aria-label="Sonraki gol" disabled={index === goals.length - 1} onClick={() => setPicked(index + 1)}>
                        <ChevronRight className={`h-5 w-5 ${index === goals.length - 1 ? 'opacity-30' : ''}`} aria-hidden="true" />
                    </button>
                </div>
            ) : (
                <p className="py-4 text-center text-sm text-slate-400">Henüz gol yok</p>
            )}

            {active && (
                <dl className="mt-4 grid grid-cols-4 gap-1 text-center">
                    {facts.map(([label, count]) => (
                        <div key={label} className="flex flex-col-reverse justify-end">
                            <dt className="text-xs leading-tight text-slate-400">{label}</dt>
                            <dd className="text-base font-bold tabular-nums text-white">{count}</dd>
                        </div>
                    ))}
                </dl>
            )}
            {missing > 0 && <p className="mt-3 text-center text-xs text-slate-400">{missing} golün yeri bilinmiyor</p>}
        </>
    );
};

/** Where this season's European goals were scored from, ours and the ones we let in. */
const EuropeanGoalMap = () => {
    const matches = useEuropeanGoals();
    const [side, setSide] = useState<Side>('own');
    const sectionRef = useRef<HTMLElement>(null);

    const all: Goal[] = matches.flatMap((match) => (match.goals ?? []).map((goal) => ({ ...goal, match })));
    if (all.length === 0) return null;

    const goalsOf = (id: Side) => all.filter((goal) => goal.isOwn === (id === 'own'));
    const scoredBy = (id: Side) => matches.reduce((sum, match) => sum + (id === 'own' ? match.fenerbahceScore : match.opponentScore), 0);

    return (
        <section ref={sectionRef} className="page-section" aria-label="Avrupa’daki Goller">
            <h3 className="text-base font-bold text-white">Avrupa’daki Goller</h3>
            <p className="mt-0.5 text-xs text-slate-400">Bu sezon {matches.length} maç, ön elemeler dahil</p>
            <SectionTabs
                look="pills"
                label="Avrupa golleri"
                tabs={SIDES.map(({ id, label }) => ({ id, label: <>{label} <span className="tabular-nums">{goalsOf(id).length}</span></> }))}
                value={side}
                onChange={setSide}
                renderTab={(id) => <GoalSide isOwn={id === 'own'} goals={goalsOf(id)} scored={scoredBy(id)} />}
                areaRef={sectionRef}
                passOn
                className="mt-3"
            />
        </section>
    );
};

export default EuropeanGoalMap;
