import { Fragment, lazy, Suspense, useCallback, useState, useEffect, useImperativeHandle, useMemo, useRef, type ReactNode, type Ref } from 'react';
import Dashboard from './components/Dashboard';
import NotificationSettings from './components/NotificationSettings';
import ErrorBoundary from './components/ErrorBoundary';
import UserAvatar from './components/UserAvatar';
import { BarChart2, Trophy } from 'lucide-react';
import { AuthProvider } from './contexts/AuthContext';
import { useMatchBootstrap } from './hooks/useMatchBootstrap';
import { useLiveMatchState } from './hooks/useLiveMatchState';
import { useBackStep } from './hooks/useBackStep';
import { useForegroundMessaging } from './hooks/useForegroundMessaging';
import { useNotificationLink } from './hooks/useNotificationLink';
import { ThemeProvider } from './contexts/ThemeContext';
import { PlayerSheetProvider } from './contexts/PlayerSheetContext';
import { DataSourceProvider } from './contexts/DataSourceContext';
import { useTheme } from './contexts/themeContextDef';
import { FENERBAHCE_ANNIVERSARY_CREST_URL, FENERBAHCE_CREST_URL } from './theme/teamCrest';
import { resolveMatchSkin } from './theme/matchSkin';
import { applyBackdropToDocument, applyMatchSkinToDocument } from './theme/theme';
import useBackdrop from './hooks/useBackdrop';
import DesktopHint from './components/DesktopHint';
import NotificationCenter from './components/NotificationCenter';
import SwipePager, { type SwipePage } from './components/SwipePager';
import OfflineNotice from './components/OfflineNotice';
import SiteNotice from './components/SiteNotice';
import InstallNotice from './components/InstallNotice';
import SeasonReportBubble from './components/SeasonReportBubble';
import ShareStrip from './components/ShareStrip';
import type { ManOfTheMatchPreview } from './components/ManOfTheMatch';
import type { MatchReactionsPreview } from './components/MatchReactions';
import CupNightBackdrop from './components/CupNightBackdrop';
import UclNightBackdrop from './components/UclNightBackdrop';
import ClassicBackdrop from './components/ClassicBackdrop';
import type { LiveMatchData, LiveMatchState, MatchData, PublishedMatchLineups } from './types';
import { ADMIN_STATUS_PREVIEW_MODE } from './utils/adminStatusPreview';
import { useLinkParam } from './utils/appLinks';
import { trackScreen } from './services/analytics';
import { lazyWithPreload } from './utils/lazyWithPreload';
import { findSeasonReport, isYearReportTime } from './utils/seasonReport';
import { getCurrentSeasonStartYear } from './utils/seasons';
import { warmOfflineData } from './utils/warmOfflineData';
import { getSavedAt, type SavedResource } from './utils/savedData';

// The home screen opens first; the other tabs follow a moment later.
const FixtureSchedule = lazyWithPreload(() => import('./components/FixtureSchedule'));
const Statistics = lazyWithPreload(() => import('./components/Statistics'));
const PredictionLeague = lazyWithPreload(() => import('./components/PredictionLeague'));
const FormationBuilder = lazyWithPreload(() => import('./components/FormationBuilder'));

const PRELOAD_TABS_MS = 2_500;
const WARM_OFFLINE_DATA_MS = 10_000;

// Only admins open this, so fans don't download it.
const AdminPanel = lazy(() => import('./components/AdminPanel'));

type TabId = 'dashboard' | 'fixtures' | 'statistics' | 'predictions' | 'builder';

/** The order of the bottom menu, which a sideways swipe follows. */
const TAB_ORDER: TabId[] = ['dashboard', 'fixtures', 'statistics', 'predictions', 'builder'];

/** Tabs a notification link can name. */
const LINKED_TABS = new Map<string | null, TabId>([
  ['fikstur', 'fixtures'], ['tahmin', 'predictions'], ['istatistik', 'statistics'],
]);
/** What each tab can show from this device without a connection. */
const SAVED_ON_TAB: Record<TabId, SavedResource[]> = {
  dashboard: ['match', 'standings'],
  fixtures: ['fixtures'],
  statistics: [],
  predictions: [],
  builder: ['squad'],
};

export interface AppRuntimeOverrides {
  safeMode: true;
  matchData: MatchData;
  liveMatchState: LiveMatchState;
  liveMatchData: LiveMatchData;
  startingXI: PublishedMatchLineups | null;
  motmPreview?: ManOfTheMatchPreview;
  reactionsPreview?: MatchReactionsPreview;
  controls?: ReactNode;
}

interface AppProps {
  runtimeOverrides?: AppRuntimeOverrides;
}

interface BottomMenuHandle {
  /** While a swiped page is still arriving, the menu already shows where it goes. */
  show: (tab: TabId | null) => void;
}

/** Keeps the arriving tab to itself, so lighting it up does not draw every page again in the middle of a swipe. */
function BottomMenu({ ref, active, onOpen }: { ref: Ref<BottomMenuHandle>; active: TabId; onOpen: (tab: TabId) => void }) {
  const [arriving, setArriving] = useState<TabId | null>(null);
  const menuTab = arriving ?? active;
  useImperativeHandle(ref, () => ({ show: setArriving }), []);
  /** The menu button of the open page goes back to its top. */
  const tapTab = (tab: TabId) => {
    if (tab !== menuTab) onOpen(tab);
    else window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };

  return (
    <nav className="app-bottom-nav fixed bottom-6 left-1/2 -translate-x-1/2 w-[94%] max-w-md glass-panel rounded-2xl p-2 flex justify-around items-center z-50" aria-label="Ana navigasyon">
      <button
        onClick={() => tapTab('dashboard')}
        className={`app-nav-button flex flex-col items-center justify-center w-14 h-16 sm:w-16 rounded-xl transition-all duration-300 ${menuTab === 'dashboard' ? 'is-active' : ''}`}
        aria-current={menuTab === 'dashboard' ? 'page' : undefined}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
        <span className="text-[0.625rem] mt-1 font-medium">Pano</span>
      </button>

      <button
        onClick={() => tapTab('fixtures')}
        className={`app-nav-button flex flex-col items-center justify-center w-14 h-16 sm:w-16 rounded-xl transition-all duration-300 ${menuTab === 'fixtures' ? 'is-active' : ''}`}
        aria-current={menuTab === 'fixtures' ? 'page' : undefined}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10m-11 9h12a2 2 0 002-2V7a2 2 0 00-2-2H6a2 2 0 00-2 2v11a2 2 0 002 2z" />
        </svg>
        <span className="text-[0.625rem] mt-1 font-medium">Fikstür</span>
      </button>

      <button
        onClick={() => tapTab('statistics')}
        className={`app-nav-button flex flex-col items-center justify-center w-14 h-16 sm:w-16 rounded-xl transition-all duration-300 ${menuTab === 'statistics' ? 'is-active' : ''}`}
        aria-current={menuTab === 'statistics' ? 'page' : undefined}
      >
        <BarChart2 className="h-7 w-7" />
        <span className="text-[0.625rem] mt-1 font-medium">İstatistikler</span>
      </button>

      <button
        onClick={() => tapTab('predictions')}
        className={`app-nav-button flex flex-col items-center justify-center w-14 h-16 sm:w-16 rounded-xl transition-all duration-300 ${menuTab === 'predictions' ? 'is-active' : ''}`}
        aria-current={menuTab === 'predictions' ? 'page' : undefined}
      >
        <Trophy className="h-7 w-7" />
        <span className="text-[0.625rem] mt-1 font-medium whitespace-nowrap">Tahmin Ligi</span>
      </button>

      <button
        onClick={() => tapTab('builder')}
        className={`app-nav-button app-nav-button-builder flex flex-col items-center justify-center w-14 h-16 sm:w-16 rounded-xl transition-all duration-300 ${menuTab === 'builder' ? 'is-active' : ''}`}
        aria-current={menuTab === 'builder' ? 'page' : undefined}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
        </svg>
        <span className="text-[0.625rem] mt-1 font-medium">Kadro Kur</span>
      </button>
    </nav>
  );
}

function AppContent({ runtimeOverrides }: AppProps) {
  const [fontsReady, setFontsReady] = useState(typeof window === 'undefined');
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const menuRef = useRef<BottomMenuHandle>(null);
  const openTab = useCallback((tab: TabId) => {
    setActiveTab(tab);
    menuRef.current?.show(null);
  }, []);
  const showArriving = useCallback((tab: TabId) => menuRef.current?.show(tab), []);
  useBackStep(activeTab !== 'dashboard', () => openTab('dashboard'));
  // A link can arrive over an open window, and only a fresh page closes the windows of the one it leaves.
  const [pageVisits, setPageVisits] = useState<Partial<Record<TabId, number>>>({});
  const openLinkedTab = useCallback((tab: TabId) => {
    setPageVisits((visits) => Object.fromEntries(
      TAB_ORDER.map((id) => [id, (visits[id] ?? 0) + (id === tab ? 0 : 1)]),
    ));
    openTab(tab);
  }, [openTab]);
  const [linkedTab, clearLinkedTab] = useLinkParam('sayfa');
  useEffect(() => {
    if (!linkedTab) return;
    clearLinkedTab();
    const tab = LINKED_TABS.get(linkedTab);
    if (tab) openLinkedTab(tab);
  }, [clearLinkedTab, linkedTab, openLinkedTab]);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminPanelRequested, setAdminPanelRequested] = useState(false);
  const openAdminPanel = () => {
    setAdminPanelRequested(true);
    setShowAdminPanel(true);
  };
  const { theme } = useTheme();
  const isWhiteKit = theme === 'white-kit';
  // The fbhub logo, not a team crest: it does not follow the club's 120th year one.
  const headerCrest = isWhiteKit ? FENERBAHCE_ANNIVERSARY_CREST_URL : FENERBAHCE_CREST_URL;

  const {
    cachedData,
    matchData,
    next3Matches,
    seasonState,
    season,
    loading,
    errorMessage,
    loadMatchData,
  } = useMatchBootstrap({ enabled: !runtimeOverrides?.safeMode });

  const { liveMatchState, liveMatchData, liveMatchError, onCountdownEnd } = useLiveMatchState(
    cachedData,
    matchData,
    { enabled: !runtimeOverrides?.safeMode },
  );

  // A new list on every render would make the open admin panel reload itself.
  const adminMatches = useMemo(
    () => [...(matchData ? [matchData] : []), ...next3Matches],
    [matchData, next3Matches],
  );

  useEffect(() => {
    if (runtimeOverrides?.safeMode) return;
    const preload = window.setTimeout(() => {
      [FixtureSchedule, Statistics, PredictionLeague, FormationBuilder].forEach((tab) => tab.preload());
    }, PRELOAD_TABS_MS);
    const warm = window.setTimeout(() => void warmOfflineData(), WARM_OFFLINE_DATA_MS);
    return () => {
      window.clearTimeout(preload);
      window.clearTimeout(warm);
    };
  }, [runtimeOverrides?.safeMode]);

  useForegroundMessaging(!runtimeOverrides?.safeMode);

  const goHome = useCallback(() => {
    openLinkedTab('dashboard');
    window.scrollTo({ top: 0 });
  }, [openLinkedTab]);
  useNotificationLink(goHome, !runtimeOverrides?.safeMode);

  useEffect(() => {
    if (!runtimeOverrides?.safeMode) trackScreen(activeTab);
  }, [activeTab, runtimeOverrides?.safeMode]);

  const displayMatchData = runtimeOverrides?.matchData ?? matchData;
  const displayLiveMatchState = runtimeOverrides?.liveMatchState ?? liveMatchState;
  const displayLiveMatchData = runtimeOverrides?.liveMatchData ?? liveMatchData;
  const safeMode = runtimeOverrides?.safeMode === true;
  const matchSkin = activeTab === 'dashboard' ? resolveMatchSkin(displayMatchData, theme) : 'default';
  const isCupNight = matchSkin !== 'default';
  const [backdrop] = useBackdrop(isCupNight);
  const isPlainBackdrop = !isWhiteKit && backdrop === 'plain';

  useEffect(() => {
    applyBackdropToDocument(backdrop, document);
  }, [backdrop]);

  useEffect(() => {
    applyMatchSkinToDocument(matchSkin, document);
    return () => applyMatchSkinToDocument('default', document);
  }, [matchSkin]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!document.fonts) {
      setFontsReady(true);
      return;
    }

    let cancelled = false;
    const markReady = () => {
      if (!cancelled) setFontsReady(true);
    };

    if (document.fonts.check('1em "Outfit"')) {
      markReady();
      return () => {
        cancelled = true;
      };
    }

    const timeoutMs = 1200;
    Promise.race([
      Promise.all([
        // Turkish letters live in a second file, so ask for both.
        document.fonts.load('400 1em "Outfit"', 'ağ').catch(() => null),
        document.fonts.ready.catch(() => null)
      ]),
      new Promise((resolve) => setTimeout(resolve, timeoutMs))
    ]).then(markReady);

    return () => {
      cancelled = true;
    };
  }, []);

  if (!fontsReady) {
    return (
      <div className="app-shell min-h-dvh w-full pb-24 relative overflow-hidden">
        <div className="app-ambient fixed top-0 left-0 w-full h-full pointer-events-none z-0">
          <div className="app-ambient-gold absolute top-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full blur-[100px]"></div>
          <div className="app-ambient-navy absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full blur-[100px]"></div>
        </div>
        <div className="relative z-10 max-w-md mx-auto h-full min-h-screen flex flex-col px-4 pt-6">
          <div className="h-10 w-52 rounded-xl bg-white/10 animate-pulse mb-2"></div>
          <div className="h-5 w-28 rounded-lg bg-white/5 animate-pulse mb-8"></div>
          <div className="glass-card rounded-3xl p-6 mb-6">
            <div className="h-6 w-56 rounded-full bg-white/10 animate-pulse mb-6"></div>
            <div className="h-28 rounded-2xl bg-white/5 animate-pulse mb-6"></div>
            <div className="h-24 rounded-2xl bg-white/5 animate-pulse"></div>
          </div>
          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="h-5 w-36 rounded-lg bg-white/10 animate-pulse"></div>
            <div className="h-14 rounded-xl bg-white/5 animate-pulse"></div>
            <div className="h-14 rounded-xl bg-white/5 animate-pulse"></div>
            <div className="h-14 rounded-xl bg-white/5 animate-pulse"></div>
          </div>
        </div>
      </div>
    );
  }

  const medallion = (
    <div className="brand-medallion w-10 h-10 rounded-full p-0.5">
      <div className="brand-medallion-inner w-full h-full rounded-full flex items-center justify-center overflow-hidden">
        <img
          src={headerCrest}
          alt={isWhiteKit ? 'Fenerbahçe 120. yıl logosu' : 'Fenerbahçe logosu'}
          className={isWhiteKit ? 'anniversary-logo' : 'w-8 h-8 object-contain'}
        />
      </div>
    </div>
  );

  const nextKickoff = next3Matches[0]?.startTimestamp ?? matchData?.startTimestamp;
  const nextKickoffMs = nextKickoff ? nextKickoff * 1000 : null;
  const seasonStartYear = season?.startYear ?? getCurrentSeasonStartYear();
  const seasonReport = findSeasonReport(nextKickoffMs, seasonState, seasonStartYear);
  const showYearReport = isYearReportTime(nextKickoffMs, seasonStartYear);

  const tabContent: Record<TabId, ReactNode> = {
    dashboard: (
      <>
        {runtimeOverrides?.controls}
        {!safeMode && <InstallNotice />}
        {!safeMode && (
          <ErrorBoundary fallbackTitle="Paylaşımlar">
            <ShareStrip
              onOpenAdmin={openAdminPanel}
              report={seasonReport || showYearReport ? (
                <>
                  {showYearReport && <SeasonReportBubble kind="year" seasonStartYear={seasonStartYear} />}
                  {seasonReport && <SeasonReportBubble key={seasonReport.kind} {...seasonReport} />}
                </>
              ) : null}
            />
          </ErrorBoundary>
        )}
        <ErrorBoundary fallbackTitle="Pano">
          <Dashboard
            matchData={displayMatchData}
            next3Matches={next3Matches}
            loading={safeMode ? false : loading && !displayMatchData}
            onRetry={safeMode ? undefined : loadMatchData}
            errorMessage={safeMode || (matchData && getSavedAt('match')) ? null : errorMessage}
            liveMatchError={safeMode ? null : liveMatchError}
            seasonState={safeMode ? 'active' : seasonState}
            season={season}
            liveMatchState={displayLiveMatchState}
            liveMatchData={displayLiveMatchData}
            onCountdownEnd={safeMode ? () => {} : onCountdownEnd}
            safeMode={safeMode}
            startingXIOverride={runtimeOverrides?.startingXI}
            motmPreview={runtimeOverrides?.motmPreview}
            reactionsPreview={runtimeOverrides?.reactionsPreview}
            onOpenBuilder={() => openTab('builder')}
          />
        </ErrorBoundary>
      </>
    ),
    fixtures: (
      <ErrorBoundary fallbackTitle="Fikstür">
        <FixtureSchedule />
      </ErrorBoundary>
    ),
    statistics: (
      <ErrorBoundary fallbackTitle="İstatistikler">
        <Statistics seasonState={seasonState} />
      </ErrorBoundary>
    ),
    predictions: (
      <ErrorBoundary fallbackTitle="Tahmin Ligi">
        <PredictionLeague
          matchData={safeMode ? null : displayMatchData}
          onOpenBuilder={() => openTab('builder')}
        />
      </ErrorBoundary>
    ),
    builder: (
      <ErrorBoundary fallbackTitle="Kadro Kur">
        <FormationBuilder />
      </ErrorBoundary>
    ),
  };
  const pages: SwipePage<TabId>[] = TAB_ORDER.map((id) => ({
    id,
    content: (
      <Fragment key={pageVisits[id] ?? 0}>
        {!safeMode && <OfflineNotice resources={SAVED_ON_TAB[id]} className="-mx-4 mb-4" />}
        <Suspense fallback={null}>{tabContent[id]}</Suspense>
      </Fragment>
    ),
  }));

  return (
    <div
      className="app-shell flex min-h-dvh w-full flex-col pb-24 relative overflow-x-clip"
      data-match-skin={isCupNight ? matchSkin : undefined}
    >
      {/* Background Effects; the plain choice leaves only the shell's own colour */}
      {isPlainBackdrop ? null : matchSkin === 'ucl-night' ? (
        <UclNightBackdrop />
      ) : isCupNight ? (
        <CupNightBackdrop />
      ) : isWhiteKit ? (
        <div className="app-ambient fixed top-0 left-0 w-full h-full pointer-events-none z-0">
          <div className="app-ambient-gold absolute top-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full blur-[100px]"></div>
          <div className="app-ambient-navy absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full blur-[100px]"></div>
        </div>
      ) : (
        <ClassicBackdrop />
      )}

      <SiteNotice />
      {!safeMode && <DesktopHint />}
      <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col">
        {/* Header */}
        <header className="app-header p-6 flex items-center justify-between">
          <div>
            <h1 className="app-brand whitespace-nowrap text-2xl max-[374px]:text-xl max-[359px]:text-lg font-bold">
              Fenerbahçe Hub
            </h1>
            <p className="app-tagline text-xs">
              {isWhiteKit ? '120. Yıla Özel' : 'Taraftar İçin'}
            </p>
          </div>
          <div className="flex items-center gap-3 max-[359px]:gap-2">
            <NotificationSettings themeOnly={safeMode} isCupNight={isCupNight} />
            {!safeMode && <NotificationCenter onGoHome={goHome} />}
            {safeMode ? medallion : (
              <UserAvatar onOpenAdmin={openAdminPanel} localAdminPreview={ADMIN_STATUS_PREVIEW_MODE}>
                {medallion}
              </UserAvatar>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex flex-1 flex-col overflow-x-clip [touch-action:pan-y_pinch-zoom]">
          <SwipePager
            pages={pages}
            active={activeTab}
            onChange={openTab}
            onSettle={showArriving}
            prepare={!safeMode}
            pageClassName="px-4"
          />
        </main>

        <BottomMenu ref={menuRef} active={activeTab} onOpen={openTab} />
        {!safeMode && adminPanelRequested && (
          <ErrorBoundary fallbackTitle="Yönetim paneli">
            <Suspense fallback={null}>
              <AdminPanel
                visible={showAdminPanel}
                matches={adminMatches}
                onClose={() => setShowAdminPanel(false)}
              />
            </Suspense>
          </ErrorBoundary>
        )}
      </div>
    </div>
  );
}

function App({ runtimeOverrides }: AppProps) {
  return (
    <ThemeProvider>
      <DataSourceProvider>
        <AuthProvider enabled={!runtimeOverrides?.safeMode}>
          <PlayerSheetProvider enabled={!runtimeOverrides?.safeMode}>
            <AppContent runtimeOverrides={runtimeOverrides} />
          </PlayerSheetProvider>
        </AuthProvider>
      </DataSourceProvider>
    </ThemeProvider>
  );
}

export default App;
