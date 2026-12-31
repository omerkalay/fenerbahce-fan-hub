import { useMemo, useRef, useState, type ReactNode } from 'react';
import MatchAbout, { type MatchAboutProps } from './MatchAbout';
import TeamButton from './clubs/TeamButton';
import LiveMatchTimeline from './LiveMatchTimeline';
import LiveMatchStats from './LiveMatchStats';
import MatchLeaders from './MatchLeaders';
import MatchLineups from './MatchLineups';
import MatchScorers from './MatchScorers';
import ShootoutKicks from './ShootoutKicks';
import ShotMap from './ShotMap';
import SwipePager from './SwipePager';
import { describeFullTime, describeLiveClock, espnIdOf, liveTeamLogo } from '../utils/liveTeam';
import { isHalftimeDisplay } from '../utils/dashboardHelpers';
import { localizeTeamName } from '../utils/localize';
import { useTheme } from '../contexts/themeContextDef';
import { resolveTeamCrest } from '../theme/teamCrest';
import type { LiveMatchData } from '../types';

type MatchCenterSection = 'events' | 'stats' | 'lineups';

interface LiveMatchScoreProps {
    data: LiveMatchData;
    useSquadPhotos?: boolean;
    initialSection?: MatchCenterSection;
    /** Finished matches: when, where and the fans' player of the match. */
    about?: MatchAboutProps & { venue: string | null };
}

const TeamCrest = ({ src, name }: { src: string | null; name: string }) => (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center sm:h-16 sm:w-16">
        {src ? (
            <img src={src} alt={`${name} logosu`} className="h-full w-full object-contain" />
        ) : (
            <span className="text-xs font-bold text-slate-300">{name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span>
        )}
    </div>
);

export default function LiveMatchScore({
    data: liveData,
    useSquadPhotos = true,
    initialSection = 'events',
    about,
}: LiveMatchScoreProps) {
    const { theme } = useTheme();
    const [activeSection, setActiveSection] = useState<MatchCenterSection>(initialSection);
    // While a swiped section is still arriving, the tabs already show where it goes.
    const [arrivingSection, setArrivingSection] = useState<MatchCenterSection | null>(null);
    const areaRef = useRef<HTMLDivElement>(null);
    const tabsRef = useRef<HTMLDivElement>(null);
    const openSection = (section: MatchCenterSection) => {
        setActiveSection(section);
        setArrivingSection(null);
    };
    const isHalftime = isHalftimeDisplay(liveData.statusDetail, liveData.displayClock);
    const homeName = localizeTeamName(liveData.homeTeam?.name || 'Ev Sahibi');
    const awayName = localizeTeamName(liveData.awayTeam?.name || 'Deplasman');
    const homeTeamCrest = resolveTeamCrest({ theme, defaultSrc: liveTeamLogo(liveData.homeTeam), teamName: homeName });
    const awayTeamCrest = resolveTeamCrest({ theme, defaultSrc: liveTeamLogo(liveData.awayTeam), teamName: awayName });
    const playerPageSide = !useSquadPhotos ? null
        : homeName === 'Fenerbahçe' ? 'home'
            : awayName === 'Fenerbahçe' ? 'away' : null;
    const isLive = liveData.matchState === 'in';
    const clockLabel = liveData.matchState === 'post' ? describeFullTime(liveData) : describeLiveClock(liveData);
    const isCup = liveData.source === 'sofascore';
    const hasLineups = Boolean(liveData.lineups);
    const tabs = useMemo<Array<{ id: MatchCenterSection; label: string }>>(() => [
        { id: 'events' as const, label: 'Olaylar' },
        { id: 'stats' as const, label: 'İstatistikler' },
        { id: 'lineups' as const, label: 'Kadrolar' },
    ].filter(({ id }) => (
        // Cup matches have no statistics, and lineups only when they were published by hand.
        !isCup || id === 'events' || (id === 'lineups' && hasLineups)
    )), [isCup, hasLineups]);

    const sections: Record<MatchCenterSection, ReactNode> = {
        events: (
            <div role="tabpanel">
                {liveData.shootout && (
                    <ShootoutKicks
                        shootout={liveData.shootout}
                        home={{ name: homeName, logo: homeTeamCrest }}
                        away={{ name: awayName, logo: awayTeamCrest }}
                    />
                )}
                <LiveMatchTimeline
                    events={liveData.events}
                    homeTeamId={liveData.homeTeam?.id}
                    awayTeamId={liveData.awayTeam?.id}
                    homeTeamName={homeName}
                    awayTeamName={awayName}
                    homeScore={liveData.homeTeam?.score}
                    awayScore={liveData.awayTeam?.score}
                    opensPlayers={playerPageSide !== null}
                />
            </div>
        ),
        stats: (
            <div role="tabpanel">
                <LiveMatchStats stats={liveData.stats} fenerbahceSide={awayName === 'Fenerbahçe' ? 'away' : 'home'} />
                {liveData.matchState === 'post' && (
                    <MatchLeaders
                        leaders={liveData.leaders}
                        squadSide={playerPageSide}
                        opponentId={playerPageSide === 'home' ? liveData.awayTeam?.id : liveData.homeTeam?.id}
                    />
                )}
                <ShotMap
                    shots={liveData.shots}
                    homeTeam={{ id: liveData.homeTeam?.id, name: homeName }}
                    awayTeam={{ id: liveData.awayTeam?.id, name: awayName }}
                />
            </div>
        ),
        lineups: (
            <div role="tabpanel">
                {liveData.lineups ? (
                    <div className="space-y-3">
                        {(!liveData.lineups.home || !liveData.lineups.away) && (
                            <p className="live-data-notice rounded-lg bg-sky-400/10 px-3 py-2 text-[0.625rem] leading-relaxed text-sky-200">
                                {!liveData.lineups.home ? homeName : awayName} İlk 11 verisi henüz gelmedi. Mevcut takım kadrosu gösteriliyor.
                            </p>
                        )}
                        <MatchLineups
                            lineups={liveData.lineups}
                            homeTeamName={homeName}
                            awayTeamName={awayName}
                            matchId={liveData.matchId}
                            useSquadPhotos={useSquadPhotos}
                            embedded
                            events={liveData.events}
                        />
                    </div>
                ) : (
                    <div className="px-4 py-8 text-center">
                        <p className="text-sm font-bold text-slate-300">İlk 11 bilgisi henüz paylaşılmadı</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">Kadro verisi geldiğinde bu bölüm otomatik güncellenecek.</p>
                    </div>
                )}
            </div>
        ),
    };

    return (
        <div ref={areaRef} className="w-full [touch-action:pan-y_pinch-zoom]">
            <section className="px-4 pt-3 sm:px-5" aria-label="Maç skoru">
                {about && <MatchAbout {...about} />}
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-5" aria-live="polite">
                    <TeamButton teamId={espnIdOf(liveData.homeTeam?.id)} className="flex min-w-0 flex-col items-center text-center">
                        <TeamCrest src={homeTeamCrest} name={homeName} />
                        <p className="mt-2 line-clamp-2 max-w-28 break-words text-xs font-bold leading-tight text-white sm:max-w-44 sm:text-sm">{homeName}</p>
                    </TeamButton>

                    <div className="min-w-[108px] pt-3 text-center sm:min-w-[150px]">
                        <p className="whitespace-nowrap text-[2.625rem] font-bold leading-none tracking-[-0.08em] text-white sm:text-5xl">
                            <span className="tabular-nums">{liveData.homeTeam?.score ?? '0'}</span>
                            <span className="px-2 text-2xl text-slate-600">–</span>
                            <span className="tabular-nums">{liveData.awayTeam?.score ?? '0'}</span>
                        </p>
                        <p className={`mt-2 flex items-center justify-center gap-1.5 text-sm font-bold tabular-nums ${isLive ? 'text-yellow-400' : 'text-slate-400'}`}>
                            {isLive && !isHalftime && <span className="h-1.5 w-1.5 rounded-full bg-yellow-400 motion-safe:animate-live-dot" aria-hidden="true" />}
                            {isLive && <span className="sr-only">Canlı</span>}
                            {clockLabel}
                        </p>
                    </div>

                    <TeamButton teamId={espnIdOf(liveData.awayTeam?.id)} className="flex min-w-0 flex-col items-center text-center">
                        <TeamCrest src={awayTeamCrest} name={awayName} />
                        <p className="mt-2 line-clamp-2 max-w-28 break-words text-xs font-bold leading-tight text-white sm:max-w-44 sm:text-sm">{awayName}</p>
                    </TeamButton>
                </div>

                <MatchScorers
                    events={liveData.events}
                    homeTeamId={liveData.homeTeam?.id}
                    awayTeamId={liveData.awayTeam?.id}
                    homeTeamName={homeName}
                    awayTeamName={awayName}
                    opensPlayers={playerPageSide !== null}
                />
            </section>

            {tabs.length > 1 && <div ref={tabsRef} className="page-tabs sticky top-0 z-10 !mx-0 mt-3 bg-[var(--app-surface)] !px-4 sm:!px-5" role="tablist" aria-label="Maç merkezi bölümleri">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={(arrivingSection ?? activeSection) === tab.id}
                        onClick={() => openSection(tab.id)}
                        className="page-tab"
                    >
                        <span>{tab.label}</span>
                    </button>
                ))}
            </div>}

            <SwipePager
                pages={tabs.map(({ id }) => ({ id, content: sections[id] }))}
                active={activeSection}
                onChange={openSection}
                onSettle={setArrivingSection}
                areaRef={areaRef}
                headRef={tabsRef}
                prepare={false}
                pageClassName={`px-4 pt-4 sm:px-5 ${about?.venue ? 'pb-5' : 'pb-8'}`}
            />
            {about?.venue && <p className="mx-4 border-t border-white/[0.07] pb-8 pt-4 text-center text-xs text-slate-400 sm:mx-5">{about.venue}</p>}
        </div>
    );
}
