import { useFixtureData } from '../hooks/useFixtureData';
import ClockNote from './ClockNote';
import CloseButton from './CloseButton';
import SwipePager from './SwipePager';
import TeamButton from './clubs/TeamButton';
import LiveMatchModal from './LiveMatchModal';
import MatchSummaryModal from './MatchSummaryModal';
import { describeLiveClock } from '../utils/liveTeam';
import { localizeCompetitionName, localizeTeamName } from '../utils/localize';
import { FENERBAHCE_ESPN_ID } from '../utils/uefaTies';
import type { FixtureMatch, FixtureTeam, LiveMatchData } from '../types';
import { useMotmResults } from '../hooks/useMotmResults';
import SeasonSelector from './SeasonSelector';
import { useEffect, useRef, useState } from 'react';
import { ChevronRight, ListFilter, RefreshCw, Search, X } from 'lucide-react';
import { resolveTeamCrest } from '../theme/teamCrest';
import { COMPETITION_FILTERS } from './fixtureFilters';

// ─── Filter types ────────────────────────────────────────

interface FilterItem {
    id: string;
    label: string;
}

// ─── Component prop types ────────────────────────────────

interface TeamInlineProps {
    match: FixtureMatch;
    team: FixtureTeam;
    isFenerbahce?: boolean;
    away?: boolean;
}

interface FixtureMatchCardProps {
    match: FixtureMatch;
    onOpenSummary?: ((match: FixtureMatch) => void) | null;
    live?: LiveRow | null;
}

/** What the match being played shows in its row. */
interface LiveRow {
    clock: string;
    onOpen: () => void;
}

// ─── Filter constants ────────────────────────────────────

const STATUS_FILTERS: FilterItem[] = [
    { id: 'upcoming', label: 'Kalan' },
    { id: 'played', label: 'Biten' },
    { id: 'all', label: 'Tümü' }
];

const VENUE_FILTERS: FilterItem[] = [
    { id: 'all', label: 'Tümü' },
    { id: 'home', label: 'İç Saha' },
    { id: 'away', label: 'Deplasman' }
];

// ─── Helpers ─────────────────────────────────────────────


const formatMatchDate = (date: string): { full: string; compact: string; weekday: string; time: string } => {
    const value = new Date(date);

    return {
        full: value.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        compact: value.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }),
        weekday: value.toLocaleDateString('tr-TR', { weekday: 'long' }),
        time: value.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    };
};

const isScoredMatch = (match: FixtureMatch): boolean => match.status.completed || match.status.state === 'in';

/** ESPN and SofaScore give one match different ids, and Fenerbahçe never play twice in this time. */
const SAME_MATCH_MS = 12 * 60 * 60 * 1000;

const withLiveScore = (match: FixtureMatch, live: LiveMatchData): FixtureMatch => ({
    ...match,
    status: { ...match.status, state: 'in' },
    homeTeam: { ...match.homeTeam, score: live.homeTeam?.score ?? '0' },
    awayTeam: { ...match.awayTeam, score: live.awayTeam?.score ?? '0' },
});

const DetailsLink = ({ label, onClick }: { label: string; onClick: () => void }) => (
    <button
        type="button"
        onClick={onClick}
        className="relative inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-semibold text-white transition-colors after:absolute after:-inset-x-3 after:-inset-y-3.5 after:content-[''] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400"
    >
        {label}
        <ChevronRight className="-mr-1 h-4 w-4 text-slate-400" aria-hidden="true" />
    </button>
);

const LiveClock = ({ clock }: { clock: string }) => (
    <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-yellow-400">
        <span className="h-1.5 w-1.5 rounded-full bg-yellow-400 motion-safe:animate-live-dot" aria-hidden="true" />
        {clock || 'Canlı'}
    </span>
);

// ─── Sub-components ──────────────────────────────────────

/** Cup matches come from SofaScore, whose team ids belong to other clubs at ESPN. */
const cardOf = (team: FixtureTeam, isFenerbahce: boolean, { source, date }: FixtureMatch) => {
    if (isFenerbahce) return { teamId: FENERBAHCE_ESPN_ID };
    return source === 'espn' ? { teamId: team.id, matchDate: Date.parse(date) } : { opponent: { matchDate: Date.parse(date), name: team.name } };
};

const TeamInline = ({ match, team, isFenerbahce = false, away = false }: TeamInlineProps) => {
    const name = localizeTeamName(team.shortName || team.name);
    const teamCrest = resolveTeamCrest({
        defaultSrc: team.logo,
        teamName: team.name,
        isFenerbahce,
    });

    return (
        <TeamButton {...cardOf(team, isFenerbahce, match)} className={`flex w-full min-w-0 items-center gap-2 text-left max-[374px]:gap-1.5 large:gap-1.5 ${away ? '' : 'flex-row-reverse'}`}>
            {teamCrest ? (
                <img src={teamCrest} alt="" className="h-7 w-7 shrink-0 object-contain max-[359px]:h-6 max-[359px]:w-6 large:h-6 large:w-6" loading="lazy" />
            ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center text-xs font-bold text-white max-[359px]:h-6 max-[359px]:w-6 large:h-6 large:w-6" aria-hidden="true">
                    {(team.abbreviation || name.slice(0, 2)).toUpperCase()}
                </span>
            )}
            <span className={`truncate text-sm font-semibold large:leading-tight large:max-[389px]:text-[0.8125rem] max-[359px]:text-xs ${away ? 'text-left' : 'text-right'} ${isFenerbahce ? 'text-yellow-400' : 'text-white'}`}>{name}</span>
        </TeamButton>
    );
};

const describeDaysLeft = (date: string): string | null => {
    const startOfDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
    const days = Math.round((startOfDay(new Date(date)) - startOfDay(new Date())) / 86_400_000);
    if (days < 0) return null;
    if (days === 0) return 'Bugün';
    return days === 1 ? 'Yarın' : `${days} gün sonra`;
};

const NextMatchTeam = ({ match, team, isFenerbahce }: { match: FixtureMatch; team: FixtureTeam; isFenerbahce: boolean }) => {
    const name = localizeTeamName(team.shortName || team.name);
    const crest = resolveTeamCrest({ defaultSrc: team.logo, teamName: team.name, isFenerbahce });
    return (
        <TeamButton {...cardOf(team, isFenerbahce, match)} className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <span className="flex h-12 w-12 items-center justify-center">
                {crest
                    ? <img src={crest} alt="" className="h-full w-full object-contain" />
                    : <span className="text-sm font-bold text-white" aria-hidden="true">{(team.abbreviation || name.slice(0, 2)).toUpperCase()}</span>}
            </span>
            <span className={`line-clamp-2 text-center text-sm font-semibold leading-tight ${isFenerbahce ? 'text-yellow-400' : 'text-white'}`}>{name}</span>
        </TeamButton>
    );
};

/**
 * The next match in the list of the whole season, between two yellow lines so it is found at once.
 * SwipePager opens the list here; scrolling to it from an effect would move the page a swipe starts on.
 */
export const NextFixtureMatch = ({ match, live = null }: { match: FixtureMatch; live?: LiveRow | null }) => {
    const isLive = isScoredMatch(match);
    const day = new Date(match.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
    const competition = (match.competitionLabel || match.competitionName).replace(/^UEFA /, '');
    const time = match.timeValid ? formatMatchDate(match.date).time : 'VS';

    return (
        <article data-opens-here className="-mx-4 -mt-px border-y-2 border-yellow-400 px-4 py-6">
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-yellow-400">{isLive ? 'Oynanan maç' : 'Sıradaki maç'}</h3>
                <span className="text-xs text-slate-300">{live ? <LiveClock clock={live.clock} /> : isLive ? 'Oynanıyor' : describeDaysLeft(match.date)}</span>
            </div>
            <div className="mt-4 flex items-start">
                <NextMatchTeam match={match} team={match.homeTeam} isFenerbahce={match.isFbHome} />
                <p className="shrink-0 px-2 text-2xl font-bold leading-[3rem] tracking-tight tabular-nums text-white">
                    {isLive ? `${match.homeTeam.score ?? '-'} : ${match.awayTeam.score ?? '-'}` : time}
                </p>
                <NextMatchTeam match={match} team={match.awayTeam} isFenerbahce={!match.isFbHome} />
            </div>
            <p className="mt-4 text-center text-xs text-slate-300">
                {[day, !match.timeValid && 'Saat belirlenmedi', competition, localizeCompetitionName(match.roundLabel ?? '')].filter(Boolean).join(' · ')}
            </p>
            {live && <div className="mt-4 flex justify-center"><DetailsLink label="Maç merkezi" onClick={live.onOpen} /></div>}
        </article>
    );
};

export const FixtureMatchCard = ({ match, onOpenSummary = null, live = null }: FixtureMatchCardProps) => {
    const dateInfo = formatMatchDate(match.date);
    const scored = isScoredMatch(match);
    const isFinished = match.status.completed || match.status.state === 'post';
    const competitionLabel = match.competitionLabel || match.competitionName;

    return (
        <article className="page-row">
            <div className="mb-3 flex items-center justify-center gap-1.5 text-xs">
                <span className={`min-w-0 truncate ${match.competitionGroup === 'friendly' ? 'text-slate-400' : 'font-semibold text-white'}`} title={competitionLabel}>
                    {competitionLabel.replace(/^UEFA /, '')}
                </span>
                {match.roundLabel && (
                    <>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="min-w-0 truncate text-slate-400">{localizeCompetitionName(match.roundLabel)}</span>
                    </>
                )}
                <span className="text-slate-600" aria-hidden="true">·</span>
                {live ? <LiveClock clock={live.clock} /> : <p className="shrink-0 whitespace-nowrap text-slate-400">
                    <span className="hidden sm:inline">{dateInfo.full}</span>
                    <span className="sm:hidden">{dateInfo.compact}</span>
                    {!scored && match.timeValid && ` ${dateInfo.weekday}`}
                    {!match.timeValid && ', Saat belirlenmedi'}
                </p>}
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)_4.25rem_minmax(0,1fr)] items-center max-[374px]:grid-cols-[minmax(0,1fr)_3rem_minmax(0,1fr)] large:grid-cols-[minmax(0,1fr)_3.25rem_minmax(0,1fr)]">
                <TeamInline
                    match={match}
                    team={match.homeTeam}
                    isFenerbahce={match.homeTeam.id === match.fbTeam.id}
                />

                <div className="text-center">
                    {scored ? (
                        <span className="font-bold text-white text-base tracking-tight">
                            {match.homeTeam.score ?? '-'} <span className="text-slate-400">:</span> {match.awayTeam.score ?? '-'}
                            {match.shootout && (
                                <span className="mt-0.5 block text-xs font-normal tabular-nums tracking-normal text-slate-400">
                                    pen. {match.shootout.home}-{match.shootout.away}
                                </span>
                            )}
                        </span>
                    ) : (
                        <span className="text-sm font-bold tabular-nums text-white">{match.timeValid ? dateInfo.time : '-'}</span>
                    )}
                </div>

                <TeamInline
                    match={match}
                    team={match.awayTeam}
                    isFenerbahce={match.awayTeam.id === match.fbTeam.id}
                    away
                />
            </div>

            {live ? (
                <div className="mt-3 flex justify-center"><DetailsLink label="Maç merkezi" onClick={live.onOpen} /></div>
            ) : isFinished && onOpenSummary && match.summaryAvailable && (
                <div className="mt-3 flex justify-center"><DetailsLink label="Maç detayı" onClick={() => onOpenSummary(match)} /></div>
            )}
        </article>
    );
};

// ─── Main component ──────────────────────────────────────

interface FixtureScheduleProps {
    /** The match on the home screen's card, while it is played and right after. */
    liveMatch?: LiveMatchData | null;
    kickoffMs?: number | null;
}

function FixtureSchedule({ liveMatch = null, kickoffMs = null }: FixtureScheduleProps) {
    const {
        loading,
        error,
        warning,
        isRefreshing,
        handleRefresh,
        isRefreshCoolingDown,
        selectedSeasonStartYear,
        setSelectedSeasonStartYear,
        seasonOptions,
        historicalSeasonSelected,
        hasUpcomingMatches,
        statusFilter,
        setStatusFilter,
        showFilters,
        setShowFilters,
        searchTerm,
        setSearchTerm,
        venueFilter,
        setVenueFilter,
        competitionFilter,
        setCompetitionFilter,
        activeAdvancedFilterCount,
        clearAdvancedFilters,
        lists: loadedLists,
        visibleMatchCount,
        activeSummaryMatch,
        activeSummaryData,
        summaryLoading,
        summaryError,
        summaryHomeLogo,
        summaryAwayLogo,
        openSummaryModal,
        closeSummaryModal,
    } = useFixtureData();
    const motmResults = useMotmResults();
    const [searchOpen, setSearchOpen] = useState(() => searchTerm !== '');
    const pageRef = useRef<HTMLDivElement>(null);
    const toolbarRef = useRef<HTMLElement>(null);
    const [showLiveMatch, setShowLiveMatch] = useState(false);
    // The list is read once per visit, so the score of the match being played comes from its own source.
    const playing = liveMatch?.matchState === 'in' && kickoffMs !== null ? liveMatch : null;
    const isPlaying = (match: FixtureMatch) => playing !== null && kickoffMs !== null
        && !match.status.completed && Math.abs(Date.parse(match.date) - kickoffMs) < SAME_MATCH_MS;
    const lists = playing
        ? { ...loadedLists, upcoming: loadedLists.upcoming.map((match) => (isPlaying(match) ? withLiveScore(match, playing) : match)) }
        : loadedLists;
    const liveRowOf = (match: FixtureMatch): LiveRow | null => (
        playing && isPlaying(match) ? { clock: describeLiveClock(playing), onOpen: () => setShowLiveMatch(true) } : null
    );
    const [nextMatch, ...laterMatches] = lists.upcoming;
    // While a swiped list is still arriving, the tabs already show where it goes.
    const [arrivingFilter, setArrivingFilter] = useState<string | null>(null);
    /** "Tümü" chosen before its list is there: go to the next match once, when it arrives. */
    const waitsForListRef = useRef(false);
    useEffect(() => {
        if (loading || !waitsForListRef.current) return;
        waitsForListRef.current = false;
        pageRef.current?.querySelector('[data-opens-here]')?.scrollIntoView({ block: 'center' });
    }, [loading]);
    const openFilter = (status: string) => {
        waitsForListRef.current = loading && status === 'all';
        setStatusFilter(status);
        setArrivingFilter(null);
    };

    const renderList = (status: string) => {
        const matches = status === 'played' ? lists.played : lists.upcoming;
        const isEmpty = matches.length === 0 && (status !== 'all' || lists.played.length === 0);
        if (isEmpty) {
            return (
                <div className="py-8 text-center">
                    <p className="text-sm text-slate-300">Bu filtre için maç bulunamadı.</p>
                </div>
            );
        }
        if (status !== 'all') {
            return matches.map((match) => (
                <FixtureMatchCard key={`${match.source}-${match.id}`} match={match} onOpenSummary={openSummaryModal} live={liveRowOf(match)} />
            ));
        }
        return (
            <div>
                {lists.played.length > 0 && (
                    <section>
                        {lists.playedOldestFirst.map((match) => (
                            <FixtureMatchCard key={`${match.source}-${match.id}`} match={match} onOpenSummary={openSummaryModal} />
                        ))}
                    </section>
                )}

                {nextMatch && (
                    <NextFixtureMatch match={nextMatch} live={liveRowOf(nextMatch)} />
                )}

                {laterMatches.length > 0 && (
                    <section>
                        {laterMatches.map((match) => (
                            <FixtureMatchCard key={`${match.source}-${match.id}`} match={match} onOpenSummary={openSummaryModal} />
                        ))}
                    </section>
                )}
            </div>
        );
    };
    return (
        <div ref={pageRef} className="min-h-screen pb-6">
            <section ref={toolbarRef} className="fixture-toolbar sticky top-0 z-30">
                <div className="flex h-11 items-center gap-1">
                    {searchOpen ? (
                        <label className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white/[0.07] px-4">
                            <Search size={18} className="shrink-0 text-yellow-400" aria-hidden="true" />
                            <input
                                type="search"
                                autoFocus
                                value={searchTerm}
                                onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(event.target.value)}
                                placeholder="Takım ara..."
                                className="block w-full min-w-0 border-0 bg-transparent p-0 text-base text-white placeholder:text-slate-400 focus:outline-none"
                                aria-label="Rakip takım ara"
                            />
                        </label>
                    ) : (
                        <>
                            <h2 className="mr-auto text-base font-bold text-white">Fikstür</h2>
                            <SeasonSelector
                                value={selectedSeasonStartYear}
                                options={seasonOptions}
                                onChange={setSelectedSeasonStartYear}
                                className="mr-1"
                            />
                        </>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            if (searchOpen) setSearchTerm('');
                            setSearchOpen(!searchOpen);
                        }}
                        className="icon-button"
                        aria-label={searchOpen ? 'Aramayı kapat' : 'Takım ara'}
                    >
                        {searchOpen ? <X size={20} aria-hidden="true" /> : <Search size={20} aria-hidden="true" />}
                    </button>
                    {!searchOpen && (
                        <>
                            <button
                                type="button"
                                onClick={() => setShowFilters((prev) => !prev)}
                                className={`icon-button relative ${showFilters || activeAdvancedFilterCount > 0 ? 'is-on' : ''}`}
                                aria-label={activeAdvancedFilterCount > 0 ? `Filtre, ${activeAdvancedFilterCount} seçili` : 'Filtre'}
                                aria-expanded={showFilters}
                            >
                                <ListFilter size={20} aria-hidden="true" />
                                {activeAdvancedFilterCount > 0 && (
                                    <span className="absolute right-0 top-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-yellow-400 px-1 text-[0.625rem] font-bold text-black" aria-hidden="true">
                                        {activeAdvancedFilterCount}
                                    </span>
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={handleRefresh}
                                disabled={loading || isRefreshing || isRefreshCoolingDown}
                                className="icon-button"
                                aria-label={isRefreshing ? 'Fikstür yenileniyor' : 'Fikstürü yenile'}
                            >
                                <RefreshCw size={18} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
                            </button>
                        </>
                    )}
                </div>

                <div className="page-tabs" role="tablist" aria-label="Maç durumu">
                    {STATUS_FILTERS.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={(arrivingFilter ?? statusFilter) === item.id}
                            onClick={() => openFilter(item.id)}
                            disabled={historicalSeasonSelected && item.id === 'upcoming'}
                            title={historicalSeasonSelected && item.id === 'upcoming' ? 'Geçmiş sezonlarda kalan maç bulunmaz' : undefined}
                            className="page-tab"
                        >
                            <span>{item.label}</span>
                        </button>
                    ))}
                </div>

                {showFilters && (
                    <div className="space-y-3 border-b border-white/10 pb-4 pt-3">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-white">Maç Filtreleri</p>
                            <CloseButton onClick={() => setShowFilters(false)} label="Filtre panelini kapat" className="-my-2 -mr-3" />
                        </div>

                        <div>
                            <p className="mb-2 text-xs text-slate-400">Saha</p>
                            <div className="flex flex-wrap gap-2">
                                {VENUE_FILTERS.map((item) => (
                                    <button
                                        key={item.id}
                                        onClick={() => setVenueFilter(item.id)}
                                        className={`min-h-9 rounded-full px-4 text-sm font-semibold transition-colors ${venueFilter === item.id
                                            ? 'bg-yellow-400 text-black'
                                            : 'bg-white/10 text-white hover:bg-white/15'
                                            }`}
                                    >
                                        {item.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <p className="mb-2 text-xs text-slate-400">Kulvar</p>
                            <div className="flex flex-wrap gap-2">
                                {COMPETITION_FILTERS.map((item) => (
                                    <button
                                        key={item.id}
                                        onClick={() => setCompetitionFilter(item.id)}
                                        className={`min-h-9 rounded-full px-4 text-sm font-semibold transition-colors ${competitionFilter === item.id
                                            ? 'bg-yellow-400 text-black'
                                            : 'bg-white/10 text-white hover:bg-white/15'
                                            }`}
                                    >
                                        {item.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-1">
                            <p className="text-xs text-slate-400">
                                {visibleMatchCount} maç gösteriliyor
                            </p>
                            <button
                                onClick={clearAdvancedFilters}
                                className="text-sm font-semibold text-white hover:text-white transition-colors"
                            >
                                Temizle
                            </button>
                        </div>
                    </div>
                )}
            </section>

            {loading ? (
                <div>
                    {Array.from({ length: 5 }).map((_, index) => (
                        <div key={index} className="page-row animate-pulse">
                            <div className="h-4 w-36 bg-white/10 rounded mb-3" />
                            <div className="h-10 w-full bg-white/5 rounded-xl" />
                        </div>
                    ))}
                </div>
            ) : (
                <section>
                    {error && (
                        <div className="page-row border-rose-400/20">
                            <p className="text-sm text-rose-200">{error}</p>
                        </div>
                    )}

                    {warning && (
                        <div className="page-row border-amber-400/20">
                            <p className="text-sm text-amber-100">{warning}</p>
                        </div>
                    )}

                    {/* Kalan, Biten and Tümü come first; past either end the swipe changes the page. */}
                    {!error && <ClockNote className="block pt-3 text-right" />}
                    {!error && (
                        <SwipePager
                            pages={STATUS_FILTERS
                                .filter(({ id }) => id !== 'upcoming' || hasUpcomingMatches || statusFilter === 'upcoming')
                                .map(({ id }) => ({ id, content: renderList(id) }))}
                            active={statusFilter}
                            onChange={openFilter}
                            onSettle={setArrivingFilter}
                            areaRef={pageRef}
                            headRef={toolbarRef}
                            gap={32}
                        />
                    )}
                </section>
            )}

            <LiveMatchModal visible={showLiveMatch && liveMatch !== null} liveMatchData={liveMatch} onClose={() => setShowLiveMatch(false)} />
            <MatchSummaryModal
                activeSummaryMatch={activeSummaryMatch}
                activeSummaryData={activeSummaryData}
                summaryLoading={summaryLoading}
                summaryError={summaryError}
                summaryHomeLogo={summaryHomeLogo}
                summaryAwayLogo={summaryAwayLogo}
                seasonStartYear={selectedSeasonStartYear}
                motmResult={activeSummaryMatch ? motmResults[String(activeSummaryMatch.id)] : null}
                onClose={closeSummaryModal}
            />
        </div>
    );
}

export default FixtureSchedule;
