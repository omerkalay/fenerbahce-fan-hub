import { useEffect, useMemo, useRef, useState } from 'react';
import type { UefaBracket, UefaBracketTie } from '../types';
import { withClock } from '../utils/kickoffClock';
import { localizeTeamName } from '../utils/localize';
import {
    buildBracketLayout,
    getBracketCanvasHeight,
    getBracketCanvasWidth,
    getBracketColumnLeft,
    getBracketSlotTop,
    UEFA_BRACKET_DENSITIES,
    UEFA_BRACKET_STAGE_SPECS,
    type UefaBracketDensity,
    type UefaBracketStageLayout,
} from '../utils/uefaBracketLayout';
import { FENERBAHCE_ESPN_ID } from '../utils/uefaTies';
import UefaRoundsView from './uefa/UefaRoundsView';
import TeamButton from './clubs/TeamButton';
import UefaTeamCrest from './UefaTeamCrest';

const formatMatchDate = (date: string | null): string => {
    if (!date) return 'Tarih bekleniyor';
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return 'Tarih bekleniyor';
    const kickoff = parsed.toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return withClock(kickoff);
};

const BracketTieCard = ({ tie }: { tie: UefaBracketTie }) => {
    const footer = tie.status === 'completed'
        ? 'Tamamlandı'
        : tie.status === 'live'
            ? 'Canlı'
            : formatMatchDate(
                tie.legs.find((leg) => !leg.status.completed)?.date
                ?? tie.legs[0]?.date
                ?? null
            );

    return (
        <article
            className="h-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-raised)] px-2.5 py-2"
            aria-label={`${tie.stageLabel} eşleşmesi`}
        >
            {tie.teams.slice(0, 2).map((team) => {
                const isWinner = String(tie.winnerTeamId) === String(team.id);
                const isFener = String(team.id) === FENERBAHCE_ESPN_ID;
                const aggregateScore = tie.aggregate?.[team.id];
                return (
                    <TeamButton
                        key={`${tie.id}-${team.id}`}
                        teamId={team.id}
                        className={`flex w-full min-w-0 text-left items-center py-0.5 gap-2 text-xs ${isFener
                            ? 'font-bold text-yellow-400'
                            : isWinner ? 'font-bold text-white' : 'text-slate-400'
                        }`}
                    >
                        <UefaTeamCrest team={team} className="h-[18px] w-[18px]" />
                        <span className="min-w-0 flex-1 truncate">
                            {localizeTeamName(team.shortName || team.name)}
                        </span>
                        <span className="shrink-0 tabular-nums">{aggregateScore ?? '–'}</span>
                    </TeamButton>
                );
            })}
            <p className={`truncate mt-1 text-[10px] ${tie.status === 'live' ? 'text-red-300' : 'text-slate-500'}`}>
                {footer}
            </p>
        </article>
    );
};

const BracketPlaceholder = () => (
    <div className="flex h-full items-center justify-center border border-dashed border-[var(--app-border)] rounded-xl px-3 text-center text-[11px] font-medium text-slate-500">
        Kura bekleniyor
    </div>
);

interface BracketConnector {
    id: string;
    path: string;
    fenerProgression: boolean;
}

const buildBracketConnectors = (
    layout: UefaBracketStageLayout[],
    density: UefaBracketDensity
): BracketConnector[] => {
    const connectors: BracketConnector[] = [];

    layout.forEach((stage, stageIndex) => {
        const nextStage = layout[stageIndex + 1];
        if (!nextStage) return;

        stage.ties.forEach((tie, slotIndex) => {
            if (!tie?.nextTieId) return;
            const targetSlotIndex = nextStage.ties.findIndex((candidate) => candidate?.id === tie.nextTieId);
            if (targetSlotIndex < 0) return;

            const startX = getBracketColumnLeft(stageIndex, density) + density.columnWidth;
            const endX = getBracketColumnLeft(stageIndex + 1, density);
            const midpointX = startX + (endX - startX) / 2;
            const startY = getBracketSlotTop(slotIndex, stage.slotCount, density) + density.cardHeight / 2;
            const endY = getBracketSlotTop(targetSlotIndex, nextStage.slotCount, density) + density.cardHeight / 2;
            connectors.push({
                id: `${tie.id}-${tie.nextTieId}`,
                path: `M ${startX} ${startY} H ${midpointX} V ${endY} H ${endX}`,
                fenerProgression: String(tie.winnerTeamId) === FENERBAHCE_ESPN_ID,
            });
        });
    });

    return connectors;
};

const isMobileBracketViewport = (): boolean => {
    if (typeof window === 'undefined') return false;
    if (typeof window.matchMedia === 'function') return window.matchMedia('(max-width: 639px)').matches;
    return window.innerWidth < 640;
};

const useIsPhone = (): boolean => {
    const [mobile, setMobile] = useState(isMobileBracketViewport);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        if (typeof window.matchMedia !== 'function') {
            const handleResize = () => setMobile(window.innerWidth < 640);
            window.addEventListener('resize', handleResize);
            return () => window.removeEventListener('resize', handleResize);
        }

        const mediaQuery = window.matchMedia('(max-width: 639px)');
        const handleChange = (event: MediaQueryListEvent) => setMobile(event.matches);
        setMobile(mediaQuery.matches);
        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
    }, []);

    return mobile;
};

const BracketCanvas = ({ layout }: { layout: UefaBracketStageLayout[] }) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const density = UEFA_BRACKET_DENSITIES.desktop;
    const connectors = useMemo(() => buildBracketConnectors(layout, density), [density, layout]);
    const canvasHeight = getBracketCanvasHeight(density);
    const canvasWidth = getBracketCanvasWidth(density);

    useEffect(() => {
        const scroller = scrollRef.current;
        if (!scroller?.scrollTo) return;

        let targetStageIndex = -1;
        let targetSlotIndex = -1;
        layout.forEach((stage, stageIndex) => {
            stage.ties.forEach((tie, slotIndex) => {
                if (tie?.teams.some((team) => String(team.id) === FENERBAHCE_ESPN_ID)) {
                    targetStageIndex = stageIndex;
                    targetSlotIndex = slotIndex;
                }
            });
        });

        if (targetStageIndex < 0) {
            targetStageIndex = layout.findIndex((stage) => stage.ties.some(Boolean));
            targetSlotIndex = 0;
        }

        if (targetStageIndex < 0) targetStageIndex = 0;
        scroller.scrollTo({
            left: Math.max(0, getBracketColumnLeft(targetStageIndex, density) - 16),
            top: Math.max(0, getBracketSlotTop(Math.max(0, targetSlotIndex), layout[targetStageIndex].slotCount, density) - 58),
            behavior: 'smooth',
        });
    }, [density, layout]);

    return (
        <div
            ref={scrollRef}
            className="h-full min-h-0 snap-x snap-mandatory overflow-auto overscroll-contain scroll-smooth"
            aria-label="UEFA turnuva ağacı"
            data-density="comfortable"
            tabIndex={0}
        >
            <div className="relative mx-4" style={{ width: canvasWidth }}>
                <div
                    className="sticky top-0 z-30 flex border-b border-white/10 bg-[var(--standings-dialog-bg)]"
                    style={{ height: density.headerHeight }}
                >
                    {layout.map((stage, stageIndex) => (
                        <div
                            key={stage.key}
                            className={`flex shrink-0 snap-start items-center font-bold text-slate-300 text-xs`}
                            style={{
                                width: density.columnWidth,
                                marginRight: stageIndex === layout.length - 1 ? 0 : density.columnGap,
                            }}
                        >
                            {stage.label}
                        </div>
                    ))}
                </div>

                <div data-testid="bracket-canvas" className="relative" style={{ height: canvasHeight }}>
                    <svg
                        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                        viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
                        preserveAspectRatio="none"
                        aria-hidden="true"
                    >
                        {connectors.map((connector) => (
                            <path
                                key={connector.id}
                                data-testid="bracket-connector"
                                d={connector.path}
                                fill="none"
                                stroke={connector.fenerProgression ? '#facc15' : 'rgba(150, 170, 230, 0.3)'}
                                strokeWidth={connector.fenerProgression ? 2.5 : 1.5}
                                vectorEffect="non-scaling-stroke"
                            />
                        ))}
                    </svg>

                    {layout.flatMap((stage, stageIndex) => stage.ties.map((tie, slotIndex) => (
                        <div
                            key={tie?.id || `${stage.key}-placeholder-${slotIndex}`}
                            className="absolute"
                            style={{
                                left: getBracketColumnLeft(stageIndex, density),
                                top: getBracketSlotTop(slotIndex, stage.slotCount, density),
                                width: density.columnWidth,
                                height: density.cardHeight,
                            }}
                        >
                            {tie
                                ? <BracketTieCard tie={tie} />
                                : <BracketPlaceholder />}
                        </div>
                    )))}
                </div>
            </div>
        </div>
    );
};

/** The whole tree where there is room for it, one round at a time on a phone. */
export const UefaBracketView = ({ bracket }: { bracket: UefaBracket | null }) => {
    const isPhone = useIsPhone();
    const layout = useMemo(() => buildBracketLayout(bracket), [bracket]);
    return isPhone ? <UefaRoundsView layout={layout} /> : <BracketCanvas layout={layout} />;
};
