import { useFixtureData } from '../hooks/useFixtureData';
import MatchSummaryModal from './MatchSummaryModal';
import { localizeTeamName } from '../utils/localize';
import type { FixtureMatch, FixtureTeam, MotmResultSummary } from '../types';
import { useMotmResults } from '../hooks/useMotmResults';
import { localizePlayerName } from '../utils/playerDisplay';
import SeasonSelector from './SeasonSelector';
import { Award, BarChart3, Search } from 'lucide-react';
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
    team: FixtureTeam;
    isFenerbahce?: boolean;
    align?: 'left' | 'right';
}

interface FixtureMatchCardProps {
    match: FixtureMatch;
    featured?: boolean;
    cardRef?: React.Ref<HTMLElement> | null;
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

    return venueName;
};

const isScoredMatch = (match: FixtureMatch): boolean => match.status.completed || match.status.state === 'in';

// ─── Sub-components ──────────────────────────────────────

const TeamInline = ({ team, isFenerbahce = false, align = 'left' }: TeamInlineProps) => {
    const { theme } = useTheme();
    const teamCrest = resolveTeamCrest({
        theme,
        defaultSrc: team.logo,
        teamName: team.name,
        isFenerbahce,
    });

    return (
        <div className={`flex items-center gap-2 min-w-0 ${align === 'right' ? 'justify-end text-right' : ''}`}>
            {align === 'right' && (
                <span className={`text-sm font-semibold truncate max-w-[120px] ${isFenerbahce ? 'text-yellow-300' : 'text-white'}`}>
                    {localizeTeamName(team.shortName || team.name)}
                </span>
            )}

            <div className={`w-9 h-9 rounded-full overflow-hidden border flex items-center justify-center shrink-0 ${isFenerbahce ? 'border-yellow-400/40 bg-yellow-400/10' : 'border-white/10 bg-white/5'}`}>
                {teamCrest ? (
                    <img src={teamCrest} alt={localizeTeamName(team.name)} className="w-full h-full object-contain p-1" loading="lazy" />
                ) : (
                    <span className="text-[10px] font-bold text-slate-200">
                        {(team.abbreviation || localizeTeamName(team.name).slice(0, 2)).toUpperCase()}
                    </span>
                )}
            </div>

            {align !== 'right' && (
                <span className={`text-sm font-semibold truncate max-w-[120px] ${isFenerbahce ? 'text-yellow-300' : 'text-white'}`}>
                    {localizeTeamName(team.shortName || team.name)}
                </span>
            )}
        </div>
    );
};

export const FixtureMatchCard = ({ match, featured = false, cardRef = null, onOpenSummary = null, motmResult = null }: FixtureMatchCardProps) => {
    const dateInfo = formatMatchDate(match.date);
    const scored = isScoredMatch(match);
    const isFinished = match.status.completed || match.status.state === 'post';
    const venueName = getDisplayVenueName(match);
    const motmWinner = isFinished && motmResult?.winnerName ? localizePlayerName(motmResult.winnerName) : null;

    return (
        <article
            ref={cardRef}
            className={`glass-panel rounded-2xl p-4 border transition-colors ${featured
                ? 'border-yellow-400/20 shadow-[0_0_24px_rgba(234,179,8,0.08)]'
                : 'border-white/5 hover:border-yellow-400/10'
                }`}
        >
            <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0 text-left">
                    <span
                        className={`block truncate text-[10px] font-semibold sm:text-[11px] ${match.competitionGroup === 'cup'
                        ? 'text-yellow-200'
                        : 'text-white'
                        }`}
                        title={match.competitionLabel || match.competitionName}
                    >
                        {match.competitionLabel || match.competitionName}
                    </span>
                    {match.roundLabel && (
                        <span className="block truncate text-[9px] text-slate-500">{match.roundLabel}</span>
                    )}
                </div>
                <p className={`shrink-0 whitespace-nowrap text-right text-[10px] sm:text-[12px] ${featured ? 'text-slate-300' : 'text-slate-400'}`}>
                    <span className="hidden min-[400px]:inline">{dateInfo.full}</span>
                    <span className="min-[400px]:hidden">{dateInfo.compact}</span>
                    {' • '}
                    {match.timeValid ? dateInfo.time : <span className="text-slate-500 italic">Saat belirlenmedi</span>}
                </p>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <TeamInline
                    team={match.homeTeam}
                    isFenerbahce={match.homeTeam.id === match.fbTeam.id}
                    align="left"
                />

                <div className="px-2 text-center shrink-0">
                    {scored ? (
                        <span className="font-black text-white text-lg tracking-tight">
                            {match.homeTeam.score ?? '-'} <span className="text-slate-500">:</span> {match.awayTeam.score ?? '-'}
                        </span>
                    ) : (
                        <span className={`font-bold text-sm ${featured ? 'text-yellow-300' : 'text-slate-400'}`}>VS</span>
                    )}
                </div>

                <TeamInline
                    team={match.awayTeam}
                    isFenerbahce={match.awayTeam.id === match.fbTeam.id}
                    align="right"
                />
            </div>

            {(venueName || motmWinner || (isFinished && onOpenSummary && match.summaryAvailable)) && (
                <div className="mt-3 pt-3 border-t border-white/5 flex items-center gap-3">
                    {motmWinner ? (
                        <p className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-slate-300" title="Maçın Oyuncusu">
                            <Award className="h-3.5 w-3.5 shrink-0 text-yellow-400" aria-hidden="true" />
                            <span className="sr-only">Maçın Oyuncusu:</span>
                            <span className="truncate font-semibold">{motmWinner}</span>
                        </p>
                    ) : (
                        <p className="text-[11px] text-slate-500 truncate min-w-0 flex-1">
                            {venueName || '\u00A0'}
                        </p>
                    )}

                    {isFinished && onOpenSummary && match.summaryAvailable && (
                        <button
                            type="button"
                            onClick={() => onOpenSummary(match)}
                            className="relative inline-flex h-9 items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-2.5 text-[10px] font-bold text-slate-200 transition-colors after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] hover:border-white/25 hover:bg-white/[0.07] hover:text-white active:translate-y-px focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 whitespace-nowrap"
                            aria-label="Maç Detayları"
                        >
                            <BarChart3 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            Maç Detayları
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
        filteredMatches,
        allFilterPlayedMatches,
        allFilterNextMatch,
        allFilterLaterMatches,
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

    return (
        <div className="min-h-screen pb-24">
            <section className="fixture-toolbar sticky top-0 z-30 mb-4 space-y-3 pt-1 pb-2 bg-gradient-to-b from-slate-950/95 via-slate-950/90 to-transparent backdrop-blur-sm">
                <div className="grid grid-cols-1 min-[360px]:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] gap-2">
                    <SeasonSelector
                        value={selectedSeasonStartYear}
                        options={seasonOptions}
                        onChange={setSelectedSeasonStartYear}
                        compact
                    />

                    <label className="fixture-search-control min-h-14 rounded-2xl border border-white/10 bg-white/[0.035] backdrop-blur-md flex min-w-0 items-center gap-2.5 px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] focus-within:border-yellow-400/35 focus-within:bg-yellow-400/[0.035] transition-colors">
                        <Search size={18} className="shrink-0 text-yellow-300" aria-hidden="true" />
                        <input
                            type="search"
                            value={searchTerm}
                            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSearchTerm(event.target.value)}
                            placeholder="Takım ara..."
                            className="fixture-search-input block w-full min-w-0 border-0 bg-transparent p-0 text-sm font-semibold text-white placeholder:text-slate-400 focus:outline-none"
                            aria-label="Rakip takım ara"
                        />
                    </label>
                </div>

                <div className="flex items-center gap-1.5">
                    <div className="grid grid-cols-3 gap-2 flex-1">
                        {STATUS_FILTERS.map((item) => (
                            <button
                                key={item.id}
                                onClick={() => setStatusFilter(item.id)}
                                disabled={historicalSeasonSelected && item.id === 'upcoming'}
                                title={historicalSeasonSelected && item.id === 'upcoming' ? 'Geçmiş sezonlarda kalan maç bulunmaz' : undefined}
                                className={`px-2 py-2 rounded-xl text-xs font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-40 ${statusFilter === item.id
                                    ? 'bg-yellow-400 text-black shadow-[0_0_18px_rgba(234,179,8,0.25)]'
                                    : 'glass-panel text-slate-300 hover:bg-white/10'
                                    }`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                        <button
                            onClick={() => setShowFilters((prev) => !prev)}
                            className={`h-[38px] px-[11px] rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${showFilters
                                ? 'border-yellow-400/30 text-yellow-300 bg-yellow-400/5'
                                : 'border-white/10 text-slate-300 bg-white/5 hover:bg-white/10'
                                }`}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18M6 12h12m-9 8h6" />
                            </svg>
                            <span className="max-[359px]:sr-only">Filtre</span>
                            {activeAdvancedFilterCount > 0 && (
                                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-yellow-400 text-black text-[9px] inline-flex items-center justify-center font-bold">
                                    {activeAdvancedFilterCount}
                                </span>
                            )}
                        </button>

                        <button
                            onClick={handleRefresh}
                            disabled={loading || isRefreshing || isRefreshCoolingDown}
                            className="h-[38px] px-[11px] rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs text-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1.5"
                            title="Fikstürü yenile"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                className={`w-4 h-4 text-yellow-300 ${isRefreshing ? 'animate-spin' : ''}`}
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v6h6M20 20v-6h-6M20 9a8 8 0 00-13.66-3.66L4 7m16 10l-2.34 2.34A8 8 0 014 15" />
                            </svg>
                            <span className="max-[359px]:sr-only">{isRefreshing ? 'Yenileniyor' : 'Yenile'}</span>
                        </button>
                    </div>
                </div>

                {showFilters && (
                    <div className="glass-panel rounded-2xl p-3 space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/5">
                            <div className="flex items-center gap-2 min-w-0">
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-yellow-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18M6 12h12m-9 8h6" />
                                </svg>
                                <p className="text-xs font-semibold text-white">Maç Filtreleri</p>
                            </div>
                            <button
                                onClick={() => setShowFilters(false)}
                                className="text-slate-400 hover:text-white hover:rotate-90 transition-all duration-300 shrink-0"
                                aria-label="Filtre panelini kapat"
                                title="Kapat"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <div>
                            <p className="text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">Saha</p>
                            <div className="flex flex-wrap gap-2">
                                {VENUE_FILTERS.map((item) => (
                                    <button
                                        key={item.id}
                                        onClick={() => setVenueFilter(item.id)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${venueFilter === item.id
                                            ? 'bg-yellow-400/10 text-yellow-200 border border-yellow-400/25'
                                            : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
                                            }`}
                                    >
                                        {item.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <p className="text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">Kulvar</p>
                            <div className="flex flex-wrap gap-2">
                                {COMPETITION_FILTERS.map((item) => (
                                    <button
                                        key={item.id}
                                        onClick={() => setCompetitionFilter(item.id)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${competitionFilter === item.id
                                            ? 'bg-blue-400/10 text-blue-200 border border-blue-400/25'
                                            : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
                                            }`}
                                    >
                                        {item.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-1">
                            <p className="text-xs text-slate-400">
                                {filteredMatches.length} maç gösteriliyor
                            </p>
                            <button
                                onClick={clearAdvancedFilters}
                                className="text-sm font-semibold text-slate-200 hover:text-white transition-colors"
                            >
                                Temizle
                            </button>
                        </div>
                    </div>
                )}
            </section>

            {loading ? (
                <div className="space-y-3">
                    {Array.from({ length: 5 }).map((_, index) => (
                        <div key={index} className="glass-panel rounded-2xl p-4 animate-pulse">
                            <div className="h-4 w-36 bg-white/10 rounded mb-3" />
                            <div className="h-10 w-full bg-white/5 rounded-xl" />
                        </div>
                    ))}
                </div>
            ) : (
                <section className="space-y-3">
                    {error && (
                        <div className="glass-panel rounded-2xl p-4 border border-rose-400/20">
                            <p className="text-sm text-rose-200">{error}</p>
                        </div>
                    )}

                    {warning && (
                        <div className="glass-panel rounded-2xl p-4 border border-amber-400/20">
                            <p className="text-sm text-amber-100">{warning}</p>
                        </div>
                    )}

                    {!error && filteredMatches.length === 0 && (
                        <div className="glass-panel rounded-2xl p-5 text-center">
                            <p className="text-sm text-slate-300">Bu filtre için maç bulunamadı.</p>
                        </div>
                    )}

                    {!error && filteredMatches.length > 0 && statusFilter !== 'all' && (
                        <div className="space-y-2.5">
                            {filteredMatches.map((match) => (
                                <FixtureMatchCard key={`${match.source}-${match.id}`} match={match} onOpenSummary={openSummaryModal} motmResult={motmResults[String(match.id)]} />
                            ))}
                        </div>
                    )}

                    {!error && filteredMatches.length > 0 && statusFilter === 'all' && (
                        <div className="relative space-y-4">
                            {allFilterPlayedMatches.length > 0 && (
                                <section className="space-y-2.5">
                                    <div className="flex items-center gap-2 px-1">
                                        <div className="h-px bg-white/10 flex-1" />
                                        <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400">Geçmiş</p>
                                        <div className="h-px bg-white/10 flex-1" />
                                    </div>
                                    {allFilterPlayedMatches.map((match) => (
                                        <FixtureMatchCard key={`${match.source}-${match.id}`} match={match} onOpenSummary={openSummaryModal} motmResult={motmResults[String(match.id)]} />
                                    ))}
                                </section>
                            )}

                            {allFilterNextMatch && (
                                <section className="space-y-2.5">
                                    {allFilterPlayedMatches.length > 0 && (
                                        <div className="flex justify-center">
                                            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-white/65 backdrop-blur-sm">
                                                <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                                                </svg>
                                                <span>Geçmiş</span>
                                                <span className="text-white/30">•</span>
                                                <span>Kaydır</span>
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex items-center gap-2 px-1">
                                        <div className="h-px bg-yellow-400/20 flex-1" />
                                        <p className="text-[11px] uppercase tracking-[0.14em] text-yellow-300">Sıradaki Maç</p>
                                        <div className="h-px bg-yellow-400/20 flex-1" />
                                    </div>
                                    <FixtureMatchCard match={allFilterNextMatch} featured cardRef={nextMatchFocusRef} onOpenSummary={openSummaryModal} />

                                    {allFilterLaterMatches.length > 0 && (
                                        <div className="flex justify-center">
                                            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-white/65 backdrop-blur-sm">
                                                <span>Kaydır</span>
                                                <span className="text-white/30">•</span>
                                                <span>Gelecek</span>
                                                <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                                </svg>
                                            </div>
                                        </div>
                                    )}
                                </section>
                            )}

                            {allFilterLaterMatches.length > 0 && (
                                <section className="space-y-2.5">
                                    <div className="flex items-center gap-2 px-1">
                                        <div className="h-px bg-white/10 flex-1" />
                                        <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400">Gelecek</p>
                                        <div className="h-px bg-white/10 flex-1" />
                                    </div>
                                    {allFilterLaterMatches.map((match) => (
                                        <FixtureMatchCard key={`${match.source}-${match.id}`} match={match} onOpenSummary={openSummaryModal} motmResult={motmResults[String(match.id)]} />
                                    ))}
                                </section>
                            )}

                        </div>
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
