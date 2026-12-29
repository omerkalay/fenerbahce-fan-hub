import { useFixtureData } from '../hooks/useFixtureData';
import ClockNote from './ClockNote';
import CloseButton from './CloseButton';
import SwipePager from './SwipePager';
import TeamButton from './clubs/TeamButton';
import MatchSummaryModal from './MatchSummaryModal';
import { localizeTeamName, localizeVenueName } from '../utils/localize';
import { FENERBAHCE_ESPN_ID } from '../utils/uefaTies';
import type { FixtureMatch, FixtureTeam, MotmResultSummary } from '../types';
import { useMotmResults } from '../hooks/useMotmResults';
import { localizePlayerName } from '../utils/playerDisplay';
import SeasonSelector from './SeasonSelector';
import { useLayoutEffect, useRef, useState } from 'react';
import { Award, ChevronRight, ListFilter, RefreshCw, Search, X } from 'lucide-react';
import { useTheme } from '../contexts/themeContextDef';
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
    align?: 'left' | 'right';
}

interface FixtureMatchCardProps {
    match: FixtureMatch;
    onOpenSummary?: ((match: FixtureMatch) => void) | null;
    motmResult?: MotmResultSummary | null;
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


const formatMatchDate = (date: string): { full: string; compact: string; time: string } => {
    const value = new Date(date);

    return {
        full: value.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        compact: value.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }),
        time: value.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    };
};

const getDisplayVenueName = (match: FixtureMatch): string | null => {
    const venueName = match?.venueName;
    if (!venueName) return null;

    if (
        match?.isFbHome &&
        /ulker|ülker|sukru|şükrü|saracoğlu|saracoglu/i.test(venueName)
    ) {
        return 'Chobani Stadyumu Şükrü Saracoğlu Spor Kompleksi';
    }

    return localizeVenueName(venueName);
};

const isScoredMatch = (match: FixtureMatch): boolean => match.status.completed || match.status.state === 'in';

// ─── Sub-components ──────────────────────────────────────

/** Cup matches come from SofaScore, whose team ids belong to other clubs at ESPN. */
const cardOf = (team: FixtureTeam, isFenerbahce: boolean, { source, date }: FixtureMatch) => {
    if (isFenerbahce) return { teamId: FENERBAHCE_ESPN_ID };
    return source === 'espn' ? { teamId: team.id, matchDate: Date.parse(date) } : { opponent: { matchDate: Date.parse(date), name: team.name } };
};

const TeamInline = ({ match, team, isFenerbahce = false, align = 'left' }: TeamInlineProps) => {
    const { theme } = useTheme();
    const teamCrest = resolveTeamCrest({
        theme,
        defaultSrc: team.logo,
        teamName: team.name,
        isFenerbahce,
    });

    return (
        <TeamButton {...cardOf(team, isFenerbahce, match)} className={`flex w-full items-center gap-2 min-w-0 ${align === 'right' ? 'justify-end text-right' : 'text-left'}`}>
            {align === 'right' && (
                <span className={`text-sm max-[359px]:text-xs font-semibold truncate max-w-[120px] ${isFenerbahce ? 'text-yellow-400' : 'text-white'}`}>
                    {localizeTeamName(team.shortName || team.name)}
                </span>
            )}

            <div className="w-9 h-9 rounded-full overflow-hidden border border-white/10 bg-white/5 flex items-center justify-center shrink-0">
                {teamCrest ? (
                    <img src={teamCrest} alt={localizeTeamName(team.name)} className="w-full h-full object-contain p-1" loading="lazy" />
                ) : (
                    <span className="text-[10px] font-bold text-white">
                        {(team.abbreviation || localizeTeamName(team.name).slice(0, 2)).toUpperCase()}
                    </span>
                )}
            </div>

            {align !== 'right' && (
                <span className={`text-sm max-[359px]:text-xs font-semibold truncate max-w-[120px] ${isFenerbahce ? 'text-yellow-400' : 'text-white'}`}>
                    {localizeTeamName(team.shortName || team.name)}
                </span>
            )}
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
    const { theme } = useTheme();
    const name = localizeTeamName(team.shortName || team.name);
    const crest = resolveTeamCrest({ theme, defaultSrc: team.logo, teamName: team.name, isFenerbahce });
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

/** The next match in the list of the whole season, between two yellow lines so it is found at once. */
export const NextFixtureMatch = ({ match, cardRef = null }: { match: FixtureMatch; cardRef?: React.Ref<HTMLElement> }) => {
    const isLive = isScoredMatch(match);
    const day = new Date(match.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
    const competition = (match.competitionLabel || match.competitionName).replace(/^UEFA /, '');
    const time = match.timeValid ? formatMatchDate(match.date).time : 'VS';

    return (
        <article ref={cardRef} data-opens-here className="-mx-4 -mt-px border-y-2 border-yellow-400 px-4 py-6">
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-yellow-400">Sıradaki maç</h3>
                <span className="text-xs text-slate-300">{isLive ? 'Oynanıyor' : describeDaysLeft(match.date)}</span>
            </div>
            <div className="mt-4 flex items-start">
                <NextMatchTeam match={match} team={match.homeTeam} isFenerbahce={match.isFbHome} />
                <p className="shrink-0 px-2 text-2xl font-bold leading-[48px] tracking-tight tabular-nums text-white">
                    {isLive ? `${match.homeTeam.score ?? '-'} : ${match.awayTeam.score ?? '-'}` : time}
                </p>
                <NextMatchTeam match={match} team={match.awayTeam} isFenerbahce={!match.isFbHome} />
            </div>
            <p className="mt-4 text-center text-xs text-slate-300">
                {[day, !match.timeValid && 'Saat belirlenmedi', competition, match.roundLabel].filter(Boolean).join(' · ')}
            </p>
        </article>
    );
};

export const FixtureMatchCard = ({ match, onOpenSummary = null, motmResult = null }: FixtureMatchCardProps) => {
    const dateInfo = formatMatchDate(match.date);
    const scored = isScoredMatch(match);
    const isFinished = match.status.completed || match.status.state === 'post';
    const venueName = getDisplayVenueName(match);
    const competitionLabel = match.competitionLabel || match.competitionName;
    const motmWinner = isFinished && motmResult?.winnerName ? localizePlayerName(motmResult.winnerName) : null;

    return (
        <article className="page-row">
            <div className="mb-3 flex items-center justify-center gap-1.5 text-xs">
                <span className={`min-w-0 truncate ${match.competitionGroup === 'friendly' ? 'text-slate-400' : 'font-semibold text-white'}`} title={competitionLabel}>
                    {competitionLabel.replace(/^UEFA /, '')}
                </span>
                {match.roundLabel && (
                    <>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="min-w-0 truncate text-slate-400">{match.roundLabel}</span>
                    </>
                )}
                <span className="text-slate-600" aria-hidden="true">·</span>
                <p className="shrink-0 whitespace-nowrap text-slate-400">
                    <span className="hidden sm:inline">{dateInfo.full}</span>
                    <span className="sm:hidden">{dateInfo.compact}</span>
                    {', '}
                    {match.timeValid ? dateInfo.time : 'Saat belirlenmedi'}
                </p>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <TeamInline
                    match={match}
                    team={match.homeTeam}
                    isFenerbahce={match.homeTeam.id === match.fbTeam.id}
                    align="left"
                />

                <div className="px-2 text-center shrink-0">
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
                        <span className="text-sm font-bold text-slate-400">VS</span>
                    )}
                </div>

                <TeamInline
                    match={match}
                    team={match.awayTeam}
                    isFenerbahce={match.awayTeam.id === match.fbTeam.id}
                    align="right"
                />
            </div>

            {(venueName || motmWinner || (isFinished && onOpenSummary && match.summaryAvailable)) && (
                <div className="mt-3 flex items-center gap-3">
                    {motmWinner ? (
                        <p className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-slate-300" title="Maçın Oyuncusu">
                            <Award className="h-3.5 w-3.5 shrink-0 text-yellow-400" aria-hidden="true" />
                            <span className="sr-only">Maçın Oyuncusu:</span>
                            <span className="truncate font-semibold">{motmWinner}</span>
                        </p>
                    ) : (
                        <p className="text-xs text-slate-400 truncate min-w-0 flex-1">
                            {venueName || '\u00A0'}
                        </p>
                    )}

                    {isFinished && onOpenSummary && match.summaryAvailable && (
                        <button
                            type="button"
                            onClick={() => onOpenSummary(match)}
                            className="relative inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-semibold text-white transition-colors after:absolute after:-inset-x-3 after:-inset-y-3.5 after:content-[''] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400"
                        >
                            Maç detayı
                            <ChevronRight className="-mr-1 h-4 w-4 text-slate-400" aria-hidden="true" />
                        </button>
                    )}
                </div>
            )}
        </article>
    );
};

// ─── Main component ──────────────────────────────────────

function FixtureSchedule() {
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
        lists,
        visibleMatchCount,
        nextMatchFocusRef,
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
    const [nextMatch, ...laterMatches] = lists.upcoming;
    // The whole season opens at the next match, not at last summer's first one.
    useLayoutEffect(() => {
        if (statusFilter === 'all') nextMatchFocusRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
    }, [nextMatchFocusRef, statusFilter]);
    // While a swiped list is still arriving, the tabs already show where it goes.
    const [arrivingFilter, setArrivingFilter] = useState<string | null>(null);
    const openFilter = (status: string) => {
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
                <FixtureMatchCard key={`${match.source}-${match.id}`} match={match} onOpenSummary={openSummaryModal} motmResult={motmResults[String(match.id)]} />
            ));
        }
        return (
            <div>
                {lists.played.length > 0 && (
                    <section>
                        {lists.playedOldestFirst.map((match) => (
                            <FixtureMatchCard key={`${match.source}-${match.id}`} match={match} onOpenSummary={openSummaryModal} motmResult={motmResults[String(match.id)]} />
                        ))}
                    </section>
                )}

                {nextMatch && (
                    <NextFixtureMatch match={nextMatch} cardRef={nextMatchFocusRef} />
                )}

                {laterMatches.length > 0 && (
                    <section>
                        {laterMatches.map((match) => (
                            <FixtureMatchCard key={`${match.source}-${match.id}`} match={match} onOpenSummary={openSummaryModal} motmResult={motmResults[String(match.id)]} />
                        ))}
                    </section>
                )}
            </div>
        );
    };
    return (
        <div ref={pageRef} className="min-h-screen pb-24">
            <section ref={toolbarRef} className="fixture-toolbar sticky top-0 z-30">
                <div className="flex h-11 items-center gap-1">
                    {searchOpen ? (
                        <label className="fixture-search-control flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white/[0.07] px-4">
                            <Search size={18} className="shrink-0 text-yellow-400" aria-hidden="true" />
                            <input
                                type="search"
                                autoFocus
                                value={searchTerm}
                                onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(event.target.value)}
                                placeholder="Takım ara..."
                                className="fixture-search-input block w-full min-w-0 border-0 bg-transparent p-0 text-base text-white placeholder:text-slate-400 focus:outline-none"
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
                                    <span className="absolute right-0 top-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-yellow-400 px-1 text-[10px] font-bold text-black" aria-hidden="true">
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
