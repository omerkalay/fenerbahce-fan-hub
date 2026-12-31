import { useEffect, useRef, useState } from 'react';
import type { UefaBracketTie, UefaJourneyTeam } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { withClock } from '../../utils/kickoffClock';
import type { UefaBracketStageLayout } from '../../utils/uefaBracketLayout';
import { hasFenerbahce, isFenerbahce, parseUefaDate, shootoutScore } from '../../utils/uefaTies';
import SwipePager from '../SwipePager';
import TeamButton from '../clubs/TeamButton';
import UefaTeamCrest from '../UefaTeamCrest';

const TAB_LABELS: Record<UefaBracketStageLayout['key'], string> = {
    'knockout-playoff': 'Play-off',
    'round-of-16': 'Son 16',
    quarterfinals: 'Çeyrek',
    semifinals: 'Yarı',
    final: 'Final',
};

const formatDate = (tie: UefaBracketTie): string => {
    const date = parseUefaDate((tie.legs.find((leg) => !leg.status.completed) ?? tie.legs[0])?.date);
    if (!date) return 'Tarih bekleniyor';
    const kickoff = date.toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return withClock(kickoff);
};

const getNote = (tie: UefaBracketTie): string | null => {
    if (tie.status === 'live') return 'Canlı';
    if (tie.status === 'upcoming') return formatDate(tie);
    const [first, second] = tie.teams;
    const penalties = first && second ? shootoutScore(tie.legs, first.id, second.id) : null;
    return penalties && `Penaltılar ${penalties}`;
};

const teamTone = (tie: UefaBracketTie, team: UefaJourneyTeam): string => {
    const isOut = tie.winnerTeamId != null && String(tie.winnerTeamId) !== String(team.id);
    if (isFenerbahce(team.id)) return `font-bold ${isOut ? 'text-yellow-400/70' : 'text-yellow-400'}`;
    return isOut ? 'text-slate-400' : 'font-semibold text-white';
};

/** `small` is the tie of the next round, one button of its own, so its teams open nothing. */
const TieTeams = ({ tie, small = false }: { tie: UefaBracketTie; small?: boolean }) => (
    <>
        {tie.teams.slice(0, 2).map((team) => (
            <TeamButton key={team.id} teamId={small ? null : team.id} className={`flex w-full min-w-0 items-center gap-2 text-left text-sm large:h-auto large:gap-1.5 large:py-0.5 large:text-xs large:leading-tight ${small ? 'h-6 large:min-h-6' : 'h-7 large:min-h-7'} ${teamTone(tie, team)}`}>
                <UefaTeamCrest team={team} className={small ? 'h-4 w-4' : 'h-5 w-5'} />
                <span className="min-w-0 flex-1 truncate">{localizeTeamName(team.shortName || team.name)}</span>
                <span className="shrink-0 tabular-nums">{tie.aggregate?.[team.id] ?? ''}</span>
            </TeamButton>
        ))}
    </>
);

const Tie = ({ tie }: { tie: UefaBracketTie | null }) => {
    if (!tie) return <p className="flex min-h-[4.75rem] items-center text-xs text-slate-400">Kura bekleniyor</p>;
    const note = getNote(tie);
    return (
        <article className="flex min-h-[4.75rem] flex-col justify-center py-2" aria-label={`${tie.stageLabel} eşleşmesi`}>
            <TieTeams tie={tie} />
            {note && <p className={`text-xs ${tie.status === 'live' ? 'text-yellow-400' : 'text-slate-400'}`}>{note}</p>}
        </article>
    );
};

/** The lines that carry one or two ties into the tie they feed. */
const Connector = ({ ties }: { ties: Array<UefaBracketTie | null> }) => {
    const advances = ties.map((tie) => isFenerbahce(tie?.winnerTeamId));
    const tone = (active: boolean) => (active ? 'z-10 border-yellow-400' : 'border-white/25');
    if (ties.length === 1) {
        return <div className="relative" aria-hidden="true"><span className={`absolute inset-x-0 top-1/2 border-t ${tone(advances[0])}`} /></div>;
    }
    return (
        <div className="relative" aria-hidden="true">
            <span className={`absolute bottom-1/2 left-0 right-1/2 top-1/4 rounded-tr-lg border-r border-t ${tone(advances[0])}`} />
            <span className={`absolute bottom-1/4 left-0 right-1/2 top-1/2 rounded-br-lg border-b border-r ${tone(advances[1])}`} />
            <span className={`absolute left-1/2 right-0 top-1/2 border-t ${tone(advances.some(Boolean))}`} />
        </div>
    );
};

const FinalTie = ({ tie }: { tie: UefaBracketTie }) => {
    const [home, away] = tie.teams;
    const note = getNote(tie);
    const winner = tie.teams.find((team) => String(team.id) === String(tie.winnerTeamId));
    const score = (team: UefaJourneyTeam | undefined) => (team ? tie.aggregate?.[team.id] : null) ?? '–';
    return (
        <article className="px-4 py-8 text-center" aria-label="Final eşleşmesi">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                {[home, away].map((team, index) => team && (
                    <TeamButton key={team.id} teamId={team.id} className={`flex min-w-0 flex-col items-center gap-2 ${index === 0 ? 'order-1' : 'order-3'}`}>
                        <UefaTeamCrest team={team} className="h-16 w-16" />
                        <p className={`max-w-full truncate text-sm ${teamTone(tie, team)}`}>{localizeTeamName(team.shortName || team.name)}</p>
                    </TeamButton>
                ))}
                <p className="order-2 text-2xl font-bold tabular-nums text-white">
                    {tie.status === 'upcoming' ? <span className="text-base font-semibold text-slate-400">Final</span> : `${score(home)}-${score(away)}`}
                </p>
            </div>
            {note && <p className="mt-4 text-xs text-slate-400">{note}</p>}
            {winner && <p className="mt-4 text-sm text-slate-300">Şampiyon <strong className="text-white">{localizeTeamName(winner.name)}</strong></p>}
        </article>
    );
};

const getInitialStage = (layout: UefaBracketStageLayout[]): number => {
    const own = layout.map((stage) => stage.ties.some(hasFenerbahce)).lastIndexOf(true);
    if (own >= 0) return own;
    return Math.max(0, layout.map((stage) => stage.ties.some(Boolean)).lastIndexOf(true));
};

const Round = ({ stage, next, onNext }: { stage: UefaBracketStageLayout; next?: UefaBracketStageLayout; onNext: () => void }) => {
    const panelRef = useRef<HTMLDivElement>(null);

    // Fenerbahçe's tie can sit far down the list, so each round opens on it.
    useEffect(() => {
        const panel = panelRef.current;
        const own = panel?.querySelector<HTMLElement>('[data-own-tie]');
        if (panel && own) panel.scrollTop = own.offsetTop - (panel.clientHeight - own.clientHeight) / 2;
    }, [stage]);

    const isDrawn = stage.ties.some(Boolean);
    const feeders = next ? stage.slotCount / next.slotCount : 1;

    return (
        <div ref={panelRef} className="relative h-full overflow-y-auto overscroll-contain" role="tabpanel" aria-label={stage.label}>
            {!isDrawn && (
                <p className="px-5 py-16 text-center text-sm text-slate-400">{stage.label} eşleşmeleri henüz belli değil.</p>
            )}
            {isDrawn && !next && stage.ties[0] && <FinalTie tie={stage.ties[0]} />}
            {isDrawn && next && next.ties.map((target, targetIndex) => {
                const ties = stage.ties.slice(targetIndex * feeders, (targetIndex + 1) * feeders);
                return (
                    <div
                        key={target?.id ?? `${next.key}-${targetIndex}`}
                        data-own-tie={ties.some(hasFenerbahce) || undefined}
                        className="grid grid-cols-[minmax(0,1fr)_1.75rem_minmax(0,38%)] gap-x-2 border-b border-[var(--app-border)] px-4 py-2 last:border-b-0"
                    >
                        <div className="grid auto-rows-fr">
                            {ties.map((tie, index) => <Tie key={tie?.id ?? index} tie={tie} />)}
                        </div>
                        <Connector ties={ties} />
                        <button
                            type="button"
                            onClick={() => onNext()}
                            aria-label={`${next.label} turunu aç`}
                            className="flex min-w-0 flex-col justify-center text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-400"
                        >
                            <span className="mb-0.5 text-xs text-slate-400">{next.label}</span>
                            {target
                                ? <TieTeams tie={target} small />
                                : <span className="text-xs text-slate-400">Belli değil</span>}
                        </button>
                    </div>
                );
            })}
        </div>
    );
};

/** Phone bracket: one round at a time, each pair of ties joined to the tie it feeds. */
const UefaRoundsView = ({ layout }: { layout: UefaBracketStageLayout[] }) => {
    const [selected, setSelected] = useState<string | null>(null);
    // While a swiped round is still arriving, the tabs already show where it goes.
    const [arriving, setArriving] = useState<string | null>(null);
    const active = selected ?? layout[getInitialStage(layout)].key;
    const open = (key: string) => {
        setSelected(key);
        setArriving(null);
    };

    return (
        <div className="flex h-full min-h-0 flex-col" aria-label="UEFA turnuva ağacı" data-density="compact">
            <div className="flex shrink-0 border-b border-[var(--app-border)]" role="tablist" aria-label="Turlar">
                {layout.map((item) => {
                    const isShown = item.key === (arriving ?? active);
                    return (
                        <button
                            key={item.key}
                            type="button"
                            role="tab"
                            aria-label={item.label}
                            aria-selected={isShown}
                            onClick={() => open(item.key)}
                            className={`h-12 flex-1 whitespace-nowrap text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-yellow-400 ${isShown
                                ? 'font-bold text-white'
                                : 'font-normal text-slate-400'
                            }`}
                        >
                            {TAB_LABELS[item.key]}
                        </button>
                    );
                })}
            </div>

            {/* Rounds come first; past either end the swipe goes on to the window's own tabs. */}
            <div className="min-h-0 flex-1">
                <SwipePager
                    pages={layout.map((stage, index) => ({
                        id: stage.key as string,
                        content: <Round stage={stage} next={layout[index + 1]} onNext={() => open(layout[index + 1].key)} />,
                    }))}
                    active={active}
                    onChange={open}
                    onSettle={setArriving}
                    prepare={false}
                    ownScroll
                />
            </div>
        </div>
    );
};

export default UefaRoundsView;
