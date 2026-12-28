import { useState, type MouseEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import PitchLines from './PitchLines';
import { localizePlayerName } from '../utils/playerDisplay';
import { findNearestSpot, PITCH, toPitch } from '../utils/shotPitch';
import type { MatchShot, ShotResult } from '../types';

const { width: WIDTH, depth: DEPTH, net: NET } = PITCH;

const RESULT_LABELS: Record<ShotResult, string> = {
    goal: 'Gol',
    saved: 'Kaleci kurtardı',
    post: 'Direkten döndü',
    blocked: 'Savunmadan döndü',
    off: 'Dışarı gitti',
};

const LEGEND: Array<{ label: string; results: ShotResult[] }> = [
    { label: 'Gol', results: ['goal'] },
    { label: 'Kurtarış', results: ['saved'] },
    { label: 'İsabetsiz', results: ['off', 'blocked', 'post'] },
];

const ShotMark = ({ cx, cy, result, own }: { cx: number; cy: number; result: ShotResult; own: boolean }) => {
    const color = own ? 'var(--app-accent)' : 'var(--app-text-soft)';
    if (result === 'goal') return <circle cx={cx} cy={cy} r={1.35} fill={color} stroke="var(--app-surface)" strokeWidth={0.4} />;
    if (result === 'saved') return <circle cx={cx} cy={cy} r={1.05} fill="var(--app-surface)" stroke={color} strokeWidth={0.45} />;
    return <circle cx={cx} cy={cy} r={0.8} fill="var(--app-subtle)" stroke="var(--app-surface)" strokeWidth={0.3} />;
};

const shotKey = (shot: MatchShot) => `${shot.clock}-${shot.player}-${shot.x}-${shot.y}`;

interface ShotMapProps {
    shots?: MatchShot[] | null;
    homeTeam: { id?: string | number; name: string };
    awayTeam: { id?: string | number; name: string };
}

/** Where each shot was taken from. Renders nothing when the provider has no positions. */
export default function ShotMap({ shots, homeTeam, awayTeam }: ShotMapProps) {
    const teams = awayTeam.name === 'Fenerbahçe' ? [awayTeam, homeTeam] : [homeTeam, awayTeam];
    const [teamIndex, setTeamIndex] = useState(0);
    const [picked, setPicked] = useState<string | null>(null);
    if (!shots?.length) return null;

    const team = teams[teamIndex];
    const own = team.name === 'Fenerbahçe';
    const teamShots = shots.filter((shot) => shot.team === String(team.id));
    const lastGoal = teamShots.map((shot) => shot.result).lastIndexOf('goal');
    // Kept by shot, not by place: the list grows and changes during a live match.
    const pickedIndex = picked === null ? -1 : teamShots.findIndex((shot) => shotKey(shot) === picked);
    const activeIndex = pickedIndex >= 0 ? pickedIndex : lastGoal >= 0 ? lastGoal : teamShots.length - 1;
    const active = teamShots[activeIndex];
    const activeSpot = active && toPitch(active.x, active.y);
    const activeEnd = active?.endX != null && active.endY != null ? toPitch(active.endX, active.endY) : null;

    const pickNearest = (event: MouseEvent<SVGSVGElement>) => {
        const nearest = findNearestSpot(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY, teamShots);
        if (nearest >= 0) setPicked(shotKey(teamShots[nearest]));
    };

    return (
        <section aria-label="Şut haritası" className="mt-7 border-t border-white/[0.07] pt-5">
            <h3 className="text-base font-bold text-white">Şut haritası</h3>

            <div className="mt-3 flex rounded-xl bg-white/5 p-1">
                {teams.map((item, index) => (
                    <button
                        key={item.name}
                        type="button"
                        aria-pressed={teamIndex === index}
                        onClick={() => { setTeamIndex(index); setPicked(null); }}
                        className={`min-h-10 flex-1 rounded-lg px-2 text-sm font-semibold transition-all ${
                            teamIndex === index ? 'bg-[var(--app-wash-strong)] text-[var(--app-text)]' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        {item.name}
                    </button>
                ))}
            </div>

            <svg
                viewBox={`0 ${-NET} ${WIDTH} ${DEPTH + NET}`}
                className="mx-auto mt-4 block w-full max-w-[560px] cursor-pointer"
                onClick={pickNearest}
                role="img"
                aria-label={`${team.name}: ${teamShots.length} şut`}
            >
                <PitchLines />
                {activeSpot && activeEnd && (
                    <line x1={activeSpot.cx} y1={activeSpot.cy} x2={activeEnd.cx} y2={activeEnd.cy} stroke={own ? 'var(--app-accent)' : 'var(--app-text-soft)'} strokeOpacity={0.6} strokeWidth={0.3} />
                )}
                {(['off', 'post', 'blocked', 'saved', 'goal'] as ShotResult[]).flatMap((result) => teamShots
                    .filter((shot) => shot.result === result)
                    .map((shot) => <ShotMark key={shotKey(shot)} {...toPitch(shot.x, shot.y)} result={result} own={own} />))}
                {activeSpot && <circle cx={activeSpot.cx} cy={activeSpot.cy} r={2.1} fill="none" stroke="var(--app-text)" strokeWidth={0.3} />}
            </svg>

            {active ? (
                <div className="mx-auto flex max-w-[560px] items-center border-y border-white/[0.07] py-1">
                    <button type="button" className="icon-button" aria-label="Önceki şut" disabled={activeIndex === 0} onClick={() => setPicked(shotKey(teamShots[activeIndex - 1]))}>
                        <ChevronLeft className={`h-5 w-5 ${activeIndex === 0 ? 'opacity-30' : ''}`} aria-hidden="true" />
                    </button>
                    <div className="min-w-0 flex-1 py-1.5 text-center" aria-live="polite">
                        <p className="truncate text-sm font-bold text-white"><span className="mr-1.5 tabular-nums text-slate-400">{active.clock}</span>{localizePlayerName(active.player)}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{active.isPenalty ? 'Penaltı · ' : ''}{RESULT_LABELS[active.result]}</p>
                    </div>
                    <button type="button" className="icon-button" aria-label="Sonraki şut" disabled={activeIndex === teamShots.length - 1} onClick={() => setPicked(shotKey(teamShots[activeIndex + 1]))}>
                        <ChevronRight className={`h-5 w-5 ${activeIndex === teamShots.length - 1 ? 'opacity-30' : ''}`} aria-hidden="true" />
                    </button>
                </div>
            ) : (
                <p className="py-4 text-center text-sm text-slate-400">Henüz şut yok</p>
            )}

            <ul className="mt-3 flex justify-center gap-5 text-xs text-slate-400">
                {LEGEND.map((item) => (
                    <li key={item.label} className="flex items-center gap-1.5">
                        <svg viewBox="-2 -2 4 4" className="h-4 w-4" aria-hidden="true"><ShotMark cx={0} cy={0} result={item.results[0]} own={own} /></svg>
                        {item.label}
                        <span className="font-bold tabular-nums text-white">{teamShots.filter((shot) => item.results.includes(shot.result)).length}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
