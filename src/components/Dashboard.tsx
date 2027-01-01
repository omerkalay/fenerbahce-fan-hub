import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { Maximize2 } from 'lucide-react';
import DashboardMatchHero from './DashboardMatchHero';
import HomeWeekMatches from './HomeWeekMatches';
import RivalScores from './RivalScores';
import DashboardStandingsPanel from './DashboardStandingsPanel';
import LineupChangeList from './LineupChangeList';
import LiveMatchModal from './LiveMatchModal';
import MatchCardSheet from './MatchCardSheet';
import Birthdays from './Birthdays';
import NationalMatches from './NationalMatches';
import NextMatchesPanel from './NextMatchesPanel';
import Poll from './Poll';
import FanPolls from './FanPolls';
import ManOfTheMatch, { type ManOfTheMatchPreview } from './ManOfTheMatch';
import MatchReactions, { type MatchReactionsPreview } from './MatchReactions';
import ScorePrediction from './ScorePrediction';
import XiPredictionCard from './XiPredictionCard';
import OpponentAnalysis from './OpponentAnalysis';
import StandingsModal, { type LeagueTab } from './StandingsModal';
import StartingXIModal from './StartingXIModal';
import TeamLogo from './TeamLogo';
import Transfers from './Transfers';
import { database } from '../firebase';
import { findVenue, isKnockoutMatch } from '../utils/liveTeam';
import { useLinkParam } from '../utils/appLinks';
import { useLineupChanges } from '../hooks/useLineupChanges';
import { useRivalScores } from '../hooks/useRivalScores';
import { FENERBAHCE_CREST_URL, resolveTeamCrest } from '../theme/teamCrest';
import { formatSeasonLabel, getCurrentSeasonStartYear, getFinishedSeasonStartYear } from '../utils/seasons';
import type { LiveMatchData, LiveMatchState, MatchData, PublishedMatchLineups, SeasonMeta, SeasonState } from '../types';
import { normalizePublishedLineups } from '../utils/lineupData';
import { localizeCompetitionName, localizeTeamName } from '../utils/localize';

interface DashboardProps {
    matchData: MatchData | null;
    next3Matches: MatchData[];
    loading: boolean;
    onRetry: (() => void) | undefined;
    errorMessage: string | null;
    liveMatchError?: string | null;
    seasonState: SeasonState;
    season: SeasonMeta | null;
    liveMatchState: LiveMatchState;
    liveMatchData: LiveMatchData | null;
    onCountdownEnd: () => void;
    safeMode?: boolean;
    startingXIOverride?: PublishedMatchLineups | null;
    motmPreview?: ManOfTheMatchPreview;
    reactionsPreview?: MatchReactionsPreview;
    onOpenBuilder?: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({
    matchData,
    next3Matches = [],
    loading,
    onRetry,
    errorMessage,
    liveMatchError = null,
    seasonState,
    season,
    liveMatchState = 'countdown',
    liveMatchData = null,
    onCountdownEnd,
    safeMode = false,
    startingXIOverride = null,
    motmPreview,
    reactionsPreview,
    onOpenBuilder,
}) => {
    const [showLiveMatchModal, setShowLiveMatchModal] = useState(false);
    const [liveModalSection, setLiveModalSection] = useState<'events' | 'stats' | 'lineups'>('events');
    const [showMatchCard, setShowMatchCard] = useState(false);
    const [showStandingsModal, setShowStandingsModal] = useState(false);
    const [standingsLeague, setStandingsLeague] = useState('');
    const [standingsTab, setStandingsTab] = useState<LeagueTab>('standings');
    const [standingsSeasonStartYear, setStandingsSeasonStartYear] = useState(() => getCurrentSeasonStartYear());
    const [showStartingXIModal, setShowStartingXIModal] = useState(false);
    const [startingXI, setStartingXI] = useState<PublishedMatchLineups | null>(null);
    const resolvedStartingXI = safeMode ? startingXIOverride : startingXI;
    const currentSeason = season?.startYear ?? getCurrentSeasonStartYear();
    const rivals = useRivalScores(currentSeason, !safeMode);
    const lineupChanges = useLineupChanges(
        safeMode || !matchData ? null : startingXI?.lineups[matchData.homeTeam.id === 3052 ? 'home' : 'away'],
        matchData?.startTimestamp ? matchData.startTimestamp * 1000 : null,
        currentSeason,
    );
    const offseasonCrest = resolveTeamCrest({
        defaultSrc: FENERBAHCE_CREST_URL,
        isFenerbahce: true,
    });

    useEffect(() => {
        if (safeMode || !matchData?.id) {
            setStartingXI(null);
            return;
        }

        const startingXIRef = ref(database, `cache/matchLineups/${matchData.id}`);
        const unsubscribe = onValue(
            startingXIRef,
            (snapshot) => {
                const value = normalizePublishedLineups(snapshot.val() as PublishedMatchLineups | null);
                setStartingXI(value && String(value.matchId) === String(matchData.id) ? value : null);
            },
            (loadError) => {
                console.error('Starting XI could not be loaded from RTDB:', loadError);
                setStartingXI(null);
            }
        );

        return unsubscribe;
    }, [matchData?.id, safeMode]);

    // "İlk 11’ler açıklandı" opens the lineups of that match right away.
    const [requestedLineupId, clearRequestedLineup] = useLinkParam('kadro');
    const loadedLineupId = safeMode ? null : startingXI?.matchId;
    useEffect(() => {
        if (!requestedLineupId || String(loadedLineupId) !== requestedLineupId) return;
        clearRequestedLineup();
        setShowStartingXIModal(true);
    }, [clearRequestedLineup, loadedLineupId, requestedLineupId]);

    // A window left open belongs to its own match, not to the next one on the card.
    const matchId = matchData?.id;
    const [windowsMatchId, setWindowsMatchId] = useState(matchId);
    if (matchId !== undefined && matchId !== windowsMatchId) {
        setWindowsMatchId(matchId);
        setShowLiveMatchModal(false);
        setShowMatchCard(false);
        setShowStartingXIModal(false);
    }

    const openStandingsModal = (league: 'superlig' | 'uefa', seasonStartYear?: number, tab: LeagueTab = 'standings') => {
        setStandingsTab(tab);
        setStandingsLeague(league);
        setStandingsSeasonStartYear(seasonStartYear ?? season?.startYear ?? getCurrentSeasonStartYear());
        setShowStandingsModal(true);
    };

    const standingsModal = (
        <StandingsModal
            visible={showStandingsModal}
            league={standingsLeague}
            initialSeasonStartYear={standingsSeasonStartYear}
            initialLeagueTab={standingsTab}
            liveStandings={rivals.standings}
            onClose={() => setShowStandingsModal(false)}
        />
    );

    if (loading) {
        return <div className="flex h-64 items-center justify-center text-yellow-400 motion-safe:animate-pulse">Yükleniyor...</div>;
    }

    if (!matchData) {
        if (seasonState === 'offseason' && !errorMessage) {
            // The new season starts on 1 July, but the one that ended is still the last with a table.
            const finishedSeason = getFinishedSeasonStartYear();
            return (
                <div className="space-y-4 pb-6">
                    <div className="glass-panel w-full rounded-2xl p-6 text-center">
                        <div className="mx-auto mb-4 h-14 w-14 rounded-full bg-gradient-to-br from-yellow-400 to-yellow-600 p-0.5 shadow-lg shadow-yellow-500/20">
                            <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-slate-950">
                                <img src={offseasonCrest || undefined} alt="Fenerbahçe" className="h-11 w-11 object-contain" />
                            </div>
                        </div>
                        <p className="text-lg font-bold text-white">
                            {formatSeasonLabel(finishedSeason)} sezonu tamamlandı
                        </p>
                        <p className="mt-2 text-sm leading-relaxed text-slate-300">Yeni sezon fikstürü açıklandığında pano otomatik güncellenecek.</p>
                    </div>
                    <Transfers seasonState={seasonState} place="home" />
                    <NationalMatches />
                    <FanPolls />
                    <DashboardStandingsPanel
                        onOpen={(league) => openStandingsModal(league, finishedSeason)}
                        seasonStartYear={finishedSeason}
                        className="mb-0"
                    />
                    {standingsModal}
                </div>
            );
        }

        return (
            <div className="mt-10 space-y-4 text-center text-slate-400">
                <p>Maç bilgisi bulunamadı.</p>
                {errorMessage && <p className="text-sm text-slate-300">{errorMessage}</p>}
                {onRetry && (
                    <button onClick={onRetry} className="min-h-11 rounded-2xl bg-yellow-400 px-5 text-sm font-bold text-black transition-colors hover:bg-yellow-300">
                        Tekrar Dene
                    </button>
                )}
            </div>
        );
    }

    const isFenerbahceHome = matchData.homeTeam.id === 3052;
    const opponent = isFenerbahceHome ? matchData.awayTeam : matchData.homeTeam;
    const lineupSides = resolvedStartingXI
        ? (['home', 'away'] as const)
            .filter((side) => Boolean(resolvedStartingXI.lineups[side]))
            .map((side) => ({
                side,
                lineup: resolvedStartingXI.lineups[side]!,
                team: side === 'home' ? resolvedStartingXI.homeTeam : resolvedStartingXI.awayTeam,
                matchTeam: side === 'home' ? matchData.homeTeam : matchData.awayTeam,
                source: resolvedStartingXI.sources?.[side] || null,
            }))
        : [];
    const singleManualFenerLineup = lineupSides.length === 1
        && lineupSides[0].source === 'manual'
        && Number(lineupSides[0].matchTeam.id) === 3052;

    // During the match the match centre has them, so Pano leaves them out once they are there.
    const liveLineups = liveMatchData?.lineups;
    const areLineupsInMatchCentre = liveMatchState === 'in' && lineupSides.every(({ side }) => Boolean(liveLineups?.[side]?.starters?.length));

    // News only until kickoff.
    const areLineupsNew = liveMatchState !== 'in' && liveMatchState !== 'post';

    // Near the match card before the match, further down with the rest of the match after it.
    const lineupCard = resolvedStartingXI && (
        <button
            type="button"
            onClick={() => setShowStartingXIModal(true)}
            className="page-section block text-left transition-colors hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400"
        >
            <span className="flex items-center justify-between gap-3">
                <span className="text-base font-bold text-white">
                    {safeMode ? 'Simülasyon İlk 11’i' : singleManualFenerLineup ? 'Fenerbahçe İlk 11’i' : areLineupsNew ? 'İlk 11’ler Açıklandı' : 'İlk 11’ler'}
                    {areLineupsNew && (
                        <>
                            <span className="ml-2 inline-block h-2 w-2 rounded-full bg-emerald-400 align-middle" aria-hidden="true" />
                            <span className="sr-only">{safeMode ? 'Yerel' : 'Yeni'}</span>
                        </>
                    )}
                </span>
                <Maximize2 className="h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden="true" />
            </span>
            {lineupSides.map(({ side, lineup, team, matchTeam }) => (
                <span key={side} className="flex items-center gap-3 border-b border-white/5 py-2.5 last:border-0 last:pb-0">
                    <TeamLogo teamId={matchTeam.id} name={team.name} logoUrl={team.logo} wrapperClassName="h-7 w-7 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{localizeTeamName(team.name)}</span>
                    <span className="text-sm font-bold tabular-nums text-slate-300">{lineup.formation || 'Diziliş hazır'}</span>
                </span>
            ))}
            {lineupChanges && <LineupChangeList changes={lineupChanges} className="border-t border-white/5 pt-3" />}
        </button>
    );

    const opponentAnalysis = {
        key: `opponent-${matchData.id}`,
        section: !safeMode && (
            <OpponentAnalysis
                matchId={matchData.id}
                venue={findVenue(matchData)}
                isKnockout={isKnockoutMatch(matchData)}
                kickoffMs={matchData.startTimestamp ? matchData.startTimestamp * 1000 : null}
            />
        )
    };
    const lineups = { key: 'lineups', section: !areLineupsInMatchCentre && lineupCard };
    const rivalScores = { key: 'rivals', section: <RivalScores {...rivals} onOpenTable={() => openStandingsModal('superlig')} /> };
    // How the last match ended for the fan.
    const lastMatch = [
        { key: 'score-result', section: !safeMode && <ScorePrediction matchData={null} /> },
        { key: 'xi-result', section: !safeMode && <XiPredictionCard matchData={null} /> },
        { key: 'motm', section: (!safeMode || motmPreview) && <ManOfTheMatch preview={safeMode ? motmPreview : undefined} /> }
    ];
    const scorePrediction = { key: 'score', section: !safeMode && <ScorePrediction matchData={matchData} showResult={false} /> };
    const xiPrediction = { key: 'xi', section: !safeMode && <XiPredictionCard matchData={matchData} showResult={false} onOpenBuilder={onOpenBuilder} /> };
    // Keyed, so a section that changes place keeps the score the fan is choosing in it.
    const matchSections = areLineupsNew
        // Until kickoff the opponent stays on top, and news of the lineups brings both predictions up with it.
        ? lineupCard
            ? [opponentAnalysis, lineups, xiPrediction, scorePrediction, rivalScores, ...lastMatch]
            : [opponentAnalysis, rivalScores, ...lastMatch, scorePrediction, xiPrediction]
        : liveMatchState === 'post'
            ? [rivalScores, ...lastMatch, lineups, opponentAnalysis, scorePrediction, xiPrediction]
            : [lineups, rivalScores, ...lastMatch, opponentAnalysis, scorePrediction, xiPrediction];

    return (
        <div className="pb-6">
            <DashboardMatchHero
                matchData={matchData}
                liveMatchState={liveMatchState}
                liveMatchData={liveMatchData}
                onCountdownEnd={onCountdownEnd}
                onOpenDetails={() => {
                    // A finished match opens on its statistics, as it does in Fikstür; cup matches have none.
                    setLiveModalSection(liveMatchState === 'post' && liveMatchData?.source !== 'sofascore' ? 'stats' : 'events');
                    setShowLiveMatchModal(true);
                }}
                onOpenLineups={() => {
                    setLiveModalSection('lineups');
                    setShowLiveMatchModal(true);
                }}
                onShareCard={() => setShowMatchCard(true)}
            />

            {(liveMatchError || errorMessage) && (
                <p role="status" className="mb-4 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-amber-200">
                    {liveMatchError || errorMessage}
                </p>
            )}

            {/* Open from kickoff until shortly after the end, when fans come to react. */}
            {(!safeMode || reactionsPreview) && (
                <div className="mb-6 empty:hidden">
                    <MatchReactions
                        key={matchData.id}
                        matchData={matchData}
                        liveMatchState={liveMatchState}
                        liveMatchData={liveMatchData}
                        preview={safeMode ? reactionsPreview : undefined}
                    />
                </div>
            )}

            {matchSections.map(({ key, section }) => (
                <div key={key} className="empty:hidden">{section}</div>
            ))}

            {/* Club news stays below everything about the match on the card. */}
            {!safeMode && <FanPolls />}

            {!safeMode && <Birthdays />}

            {!safeMode && <NationalMatches />}

            {!safeMode && <Transfers seasonState={seasonState} place="home" />}

            <NextMatchesPanel next3Matches={next3Matches} currentMatch={matchData} />
            {!safeMode && (
                <HomeWeekMatches
                    seasonStartYear={currentSeason}
                    today={rivals.today}
                    onOpen={() => openStandingsModal('superlig', currentSeason, 'week')}
                />
            )}
            <DashboardStandingsPanel
                onOpen={openStandingsModal}
                seasonStartYear={currentSeason}
                liveStandings={rivals.standings}
            />

            <div>
                <Poll opponentName={localizeTeamName(opponent.name)} matchId={matchData.id} startTimestamp={matchData.startTimestamp} previewOnly={safeMode} />
            </div>

            {resolvedStartingXI && (
                <StartingXIModal
                    visible={showStartingXIModal}
                    data={resolvedStartingXI}
                    onClose={() => setShowStartingXIModal(false)}
                    isSimulation={safeMode}
                    changes={lineupChanges}
                    isNew={areLineupsNew}
                    useSquadPhotos={!safeMode}
                />
            )}

            <LiveMatchModal
                visible={showLiveMatchModal}
                errorMessage={liveMatchError}
                onClose={() => setShowLiveMatchModal(false)}
                liveMatchData={liveMatchData}
                useSquadPhotos={!safeMode}
                initialSection={liveModalSection}
                onShareCard={() => setShowMatchCard(true)}
            />
            {showMatchCard && liveMatchData?.matchState === 'post' && (
                <MatchCardSheet
                    match={liveMatchData}
                    competition={localizeCompetitionName(matchData.tournament.uniqueTournament?.name ?? matchData.tournament.name)}
                    kickoffAt={matchData.startTimestamp * 1000}
                    predictionMatchId={String(matchData.id)}
                    useSquadPhotos={!safeMode}
                    onClose={() => setShowMatchCard(false)}
                />
            )}
            {standingsModal}
        </div>
    );
};

export default Dashboard;
