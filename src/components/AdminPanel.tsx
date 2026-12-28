import ModalViewport from './ModalViewport';
import SwipePager from './SwipePager';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import CloseButton from './CloseButton';
import { ADMIN_PANEL_LAYER } from './modalLayers';
import AdminLineupPanel from './admin/AdminLineupPanel';
import AdminPlayerStatusManager from './admin/AdminPlayerStatusManager';
import AdminSitePanel from './admin/AdminSitePanel';
import AdminUsagePanel from './admin/AdminUsagePanel';
import {
    fetchAdminLineup,
    fetchAdminOverview,
    fetchAdminPlayerStatus,
    adjustAdminCards,
    refreshAdminCards,
    fetchAdminSession,
    publishAdminPlayerStatus,
    publishAdminLineup,
    releaseAdminLineup,
    unpublishAdminLineup,
    saveAdminPlayerStatusDraft,
    saveAdminLineupDraft,
    updateAdminSettings,
    updateAdminAppearance,
    updateAdminDataSource,
    refreshAdminDataCache,
    type AdminLineupDetail,
    type AdminOverview,
    type AdminPlayerStatusEntry,
    type AdminPlayerStatusState
} from '../services/admin';
import { fetchPlayerStatus, fetchSquad } from '../services/api';
import type { AdminLineupSettings, DataSourceMode, DataSourceResource, FormationDraft, MatchData, Player, PublishedMatchLineups } from '../types';
import { ADMIN_STATUS_PREVIEW_MODE } from '../utils/adminStatusPreview';
import { useTheme } from '../contexts/themeContextDef';
import { getCurrentSeasonStartYear, getRecentSeasonOptions } from '../utils/seasons';
import { DATA_RESOURCE_LABELS } from '../utils/dataResources';
import { normalizePublishedLineups } from '../utils/lineupData';

interface AdminPanelProps {
    visible: boolean;
    matches: MatchData[];
    onClose: () => void;
}

type AdminTab = 'overview' | 'usage' | 'lineups' | 'player-status';

const ADMIN_TABS: Array<{ id: AdminTab; label: string }> = [
    { id: 'overview', label: 'Site' },
    { id: 'lineups', label: 'İlk 11' },
    { id: 'player-status', label: 'Oyuncular' },
    { id: 'usage', label: 'Taraftarlar' }
];

const LINEUP_AUTO_REFRESH_MS = 30_000;

const findLineupPreview = (detail: AdminLineupDetail | null): PublishedMatchLineups | null => (
    normalizePublishedLineups(detail?.published || detail?.detection?.payload || null)
);

const AdminPanel = ({ visible, matches, onClose }: AdminPanelProps) => {
    const [tab, setTab] = useState<AdminTab>(() => ADMIN_STATUS_PREVIEW_MODE ? 'player-status' : 'overview');
    // While a swiped tab is still arriving, the tab row already shows where it goes.
    const [arrivingTab, setArrivingTab] = useState<AdminTab | null>(null);
    const openTab = (next: AdminTab) => {
        setTab(next);
        setArrivingTab(null);
    };
    const { whiteKitEnabled } = useTheme();
    const [overview, setOverview] = useState<AdminOverview | null>(null);
    const [selectedMatchId, setSelectedMatchId] = useState<string>('');
    const [lineupDetail, setLineupDetail] = useState<AdminLineupDetail | null>(null);
    const [playerStatusState, setPlayerStatusState] = useState<AdminPlayerStatusState | null>(null);
    const [squad, setSquad] = useState<Player[]>([]);
    const [draft, setDraft] = useState<FormationDraft | null>(null);
    const [lineupEditorOpen, setLineupEditorOpen] = useState(false);
    const [dataSeasonStartYear, setDataSeasonStartYear] = useState(() => getCurrentSeasonStartYear());
    const [busy, setBusy] = useState(false);
    const [lineupRefreshing, setLineupRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const lineupRequestRef = useRef(0);
    const lineupRefreshInFlightRef = useRef(false);
    const playerStatusRequestRef = useRef(0);
    const dataSeasonOptions = useMemo(() => getRecentSeasonOptions(), []);

    const uniqueMatches = useMemo(() => {
        const seen = new Set<number>();
        return matches.filter((match) => {
            if (seen.has(match.id)) return false;
            seen.add(match.id);
            return true;
        });
    }, [matches]);

    const loadOverview = useCallback(async () => {
        const data = await fetchAdminOverview();
        setOverview(data);
        if (data.dataSources?.seasonStartYear) setDataSeasonStartYear(data.dataSources.seasonStartYear);
    }, []);

    const loadLineup = useCallback(async (
        matchId: string,
        { preserveDraft = false }: { preserveDraft?: boolean } = {}
    ) => {
        if (!matchId) return;
        const requestId = ++lineupRequestRef.current;
        const data = await fetchAdminLineup(matchId);
        if (requestId !== lineupRequestRef.current) return;
        setLineupDetail(data);
        if (!preserveDraft) setDraft(data.draft);
        if (!preserveDraft) {
            setLineupEditorOpen((current) => findLineupPreview(data) ? current : true);
        }
    }, []);

    const refreshLineupStatus = useCallback(async (matchId: string, showNotice = false) => {
        if (!matchId || lineupRefreshInFlightRef.current) return;
        lineupRefreshInFlightRef.current = true;
        setLineupRefreshing(true);
        if (showNotice) {
            setError(null);
            setNotice(null);
        }
        try {
            await loadLineup(matchId, { preserveDraft: true });
            if (showNotice) setNotice('Yenilendi.');
        } catch (refreshError) {
            setError((refreshError as Error).message);
        } finally {
            lineupRefreshInFlightRef.current = false;
            setLineupRefreshing(false);
        }
    }, [loadLineup]);

    const loadPlayerStatuses = useCallback(async () => {
        const requestId = ++playerStatusRequestRef.current;
        const squadPromise = fetchSquad();
        let data: AdminPlayerStatusState;

        if (ADMIN_STATUS_PREVIEW_MODE) {
            const publicEntries = await fetchPlayerStatus();
            data = {
                published: publicEntries
                    .filter((entry): entry is typeof entry & { status: AdminPlayerStatusEntry['status'] } => entry.status !== 'fit')
                    .map((entry, index) => ({
                        playerId: entry.playerId || `legacy-${String(index + 1).padStart(16, '0')}`,
                        source: entry.source || 'manual',
                        name: entry.name,
                        status: entry.status,
                        detail: entry.detail,
                        returnDate: entry.returnDate,
                        updatedAt: entry.updatedAt
                    })),
                draft: null,
                revision: 0,
                lastPublishedAt: publicEntries.reduce((latest, entry) => Math.max(latest, entry.updatedAt || 0), 0) || null
            };
        } else {
            data = await fetchAdminPlayerStatus();
        }

        const loadedSquad = await squadPromise;
        if (requestId !== playerStatusRequestRef.current) return;
        setPlayerStatusState(data);
        setSquad(loadedSquad);
    }, []);

    useEffect(() => {
        if (!visible) return;
        if (ADMIN_STATUS_PREVIEW_MODE) {
            setTab('player-status');
            setBusy(false);
            setError(null);
            return;
        }
        let cancelled = false;
        setBusy(true);
        setError(null);
        void Promise.all([fetchAdminSession(), loadOverview()])
            .then(() => {
                if (cancelled) return;
                setSelectedMatchId((current) => (
                    current && uniqueMatches.some((match) => String(match.id) === current)
                        ? current
                        : String(uniqueMatches[0]?.id || '')
                ));
            })
            .catch((requestError) => {
                if (!cancelled) setError((requestError as Error).message);
            })
            .finally(() => {
                if (!cancelled) setBusy(false);
            });
        return () => { cancelled = true; };
    }, [loadOverview, uniqueMatches, visible]);

    useEffect(() => {
        if (!visible || !selectedMatchId) return;
        let cancelled = false;
        setBusy(true);
        setError(null);
        void loadLineup(selectedMatchId)
            .catch((requestError) => {
                if (!cancelled) setError((requestError as Error).message);
            })
            .finally(() => {
                if (!cancelled) setBusy(false);
            });
        return () => { cancelled = true; };
    }, [loadLineup, selectedMatchId, visible]);

    useEffect(() => {
        setLineupEditorOpen(false);
    }, [selectedMatchId]);

    useEffect(() => {
        if (
            ADMIN_STATUS_PREVIEW_MODE
            || !visible
            || tab !== 'lineups'
            || !selectedMatchId
            || busy
        ) return;

        const timer = window.setInterval(() => {
            void refreshLineupStatus(selectedMatchId);
        }, LINEUP_AUTO_REFRESH_MS);
        return () => window.clearInterval(timer);
    }, [busy, refreshLineupStatus, selectedMatchId, tab, visible]);

    useEffect(() => {
        if (!visible || tab !== 'player-status') return;
        let cancelled = false;
        setBusy(true);
        setError(null);
        void loadPlayerStatuses()
            .catch((requestError) => {
                if (!cancelled) setError((requestError as Error).message);
            })
            .finally(() => {
                if (!cancelled) setBusy(false);
            });
        return () => { cancelled = true; };
    }, [loadPlayerStatuses, tab, visible]);

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(() => setNotice(null), 10_000);
        return () => window.clearTimeout(timer);
    }, [notice]);

    useEffect(() => {
        if (visible) return;
        setError(null);
        setNotice(null);
    }, [visible]);

    useEffect(() => {
        if (!visible) return;

        const root = document.documentElement;
        const body = document.body;
        const scrollY = window.scrollY;
        const previous = {
            rootOverflow: root.style.overflow,
            rootOverscrollBehavior: root.style.overscrollBehavior,
            bodyOverflow: body.style.overflow,
            bodyOverscrollBehavior: body.style.overscrollBehavior,
            bodyPosition: body.style.position,
            bodyTop: body.style.top,
            bodyLeft: body.style.left,
            bodyRight: body.style.right,
            bodyWidth: body.style.width
        };

        root.style.overflow = 'hidden';
        root.style.overscrollBehavior = 'none';
        body.style.overflow = 'hidden';
        body.style.overscrollBehavior = 'none';
        body.style.position = 'fixed';
        body.style.top = `-${scrollY}px`;
        body.style.left = '0';
        body.style.right = '0';
        body.style.width = '100%';

        return () => {
            root.style.overflow = previous.rootOverflow;
            root.style.overscrollBehavior = previous.rootOverscrollBehavior;
            body.style.overflow = previous.bodyOverflow;
            body.style.overscrollBehavior = previous.bodyOverscrollBehavior;
            body.style.position = previous.bodyPosition;
            body.style.top = previous.bodyTop;
            body.style.left = previous.bodyLeft;
            body.style.right = previous.bodyRight;
            body.style.width = previous.bodyWidth;
            if (scrollY > 0) window.scrollTo({ top: scrollY, left: 0, behavior: 'auto' });
        };
    }, [visible]);

    const runAction = async (action: () => Promise<void>, successMessage: string) => {
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            await action();
            setNotice(successMessage);
        } catch (actionError) {
            setError((actionError as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const updateSettings = async (settings: AdminLineupSettings) => {
        await runAction(async () => {
            const result = await updateAdminSettings(settings);
            setOverview((current) => current ? { ...current, settings: result.settings } : current);
            setLineupDetail((current) => current ? { ...current, settings: result.settings } : current);
        }, 'Ayar kaydedildi.');
    };

    const updateDataSource = async (resource: DataSourceResource, mode: DataSourceMode) => {
        const snapshot = overview?.dataSources?.snapshots?.[String(dataSeasonStartYear)]?.[resource];
        if (mode === 'cache' && !snapshot?.data) {
            setError(`${DATA_RESOURCE_LABELS[resource]} için bu sezonun kaydı yok. Önce yenile.`);
            return;
        }
        await runAction(async () => {
            const result = await updateAdminDataSource(resource, mode);
            setOverview((current) => current?.dataSources ? {
                ...current,
                dataSources: { ...current.dataSources, modes: result.modes }
            } : current);
        }, `${DATA_RESOURCE_LABELS[resource]} artık ${mode === 'espn' ? 'canlı bilgiyi' : 'son kaydı'} gösteriyor.`);
    };

    const updateWhiteKit = (enabled: boolean) => runAction(async () => {
        await updateAdminAppearance(enabled);
    }, enabled ? 'Beyaz Forma açıldı.' : 'Beyaz Forma kapatıldı.');

    const refreshDataCache = async (resource: DataSourceResource | 'all') => {
        await runAction(async () => {
            await refreshAdminDataCache(resource, dataSeasonStartYear);
            await loadOverview();
        }, resource === 'all' ? 'Hepsi yenilendi.' : `${DATA_RESOURCE_LABELS[resource]} yenilendi.`);
    };

    const saveDraft = async () => {
        if (!selectedMatchId || !draft) return;
        await runAction(async () => {
            const result = await saveAdminLineupDraft(selectedMatchId, draft);
            setDraft(result.draft);
            await loadLineup(selectedMatchId);
        }, 'Taslak kaydedildi, sitede görünmez.');
    };

    const publish = async (mode: 'detected' | 'manual') => {
        if (!selectedMatchId) return;
        await runAction(async () => {
            if (mode === 'manual') {
                if (!draft || draft.players.length !== 11) {
                    throw new Error('Yayınlamak için 11 oyuncu seç.');
                }
                const result = await saveAdminLineupDraft(selectedMatchId, draft);
                setDraft(result.draft);
            }
            await publishAdminLineup(selectedMatchId, mode);
            await loadLineup(selectedMatchId);
            setLineupEditorOpen(false);
        }, mode === 'detected' ? 'ESPN kadrosu yayınlandı.' : 'Kurduğun kadro yayınlandı.');
    };

    const release = async () => {
        if (!selectedMatchId) return;
        await runAction(async () => {
            await releaseAdminLineup(selectedMatchId);
            await loadLineup(selectedMatchId);
        }, 'Bu maçta kadro yeniden otomatik gelir.');
    };

    const unpublish = async () => {
        if (!selectedMatchId) return;
        await runAction(async () => {
            await unpublishAdminLineup(selectedMatchId);
            await loadLineup(selectedMatchId);
            setLineupEditorOpen(true);
        }, 'Kadro siteden kaldırıldı. Bu maçta otomatik yayın kapandı.');
    };

    const savePlayerStatuses = async (entries: AdminPlayerStatusEntry[], hiddenAuto: string[]) => {
        await runAction(async () => {
            const revision = playerStatusState?.revision || 0;
            if (ADMIN_STATUS_PREVIEW_MODE) {
                setPlayerStatusState((current) => current ? {
                    ...current,
                    draft: { baseRevision: current.revision, entries, hiddenAuto, updatedAt: Date.now() }
                } : current);
                return;
            }
            const result = await saveAdminPlayerStatusDraft(revision, entries, hiddenAuto);
            setPlayerStatusState((current) => current ? { ...current, draft: result.draft } : current);
        }, ADMIN_STATUS_PREVIEW_MODE ? 'Deneme taslağı güncellendi, siteye gitmedi.' : 'Taslak kaydedildi, sitede görünmez.');
    };

    const publishPlayerStatuses = async (entries: AdminPlayerStatusEntry[], hiddenAuto: string[]) => {
        await runAction(async () => {
            const revision = playerStatusState?.revision || 0;
            if (ADMIN_STATUS_PREVIEW_MODE) {
                const now = Date.now();
                setPlayerStatusState((current) => current ? {
                    published: entries.map((entry) => ({ ...entry, updatedAt: now })),
                    draft: null,
                    revision: current.revision + 1,
                    lastPublishedAt: now
                } : current);
                return;
            }
            await saveAdminPlayerStatusDraft(revision, entries, hiddenAuto);
            const result = await publishAdminPlayerStatus(revision);
            setPlayerStatusState((current) => ({
                ...current,
                published: result.published,
                draft: null,
                revision: result.revision,
                lastPublishedAt: result.lastPublishedAt
            }));
        }, ADMIN_STATUS_PREVIEW_MODE ? 'Deneme listesi güncellendi, siteye gitmedi.' : 'Liste yayınlandı.');
    };

    const refreshCards = async () => {
        await runAction(async () => {
            setPlayerStatusState(await refreshAdminCards());
        }, 'Kartlar sayıldı, sitedeki liste güncellendi.');
    };

    const adjustCards = async (playerKey: string, delta: number) => {
        await runAction(async () => {
            setPlayerStatusState(await adjustAdminCards(playerKey, delta));
        }, 'Kart sayısı düzeltildi, sitedeki liste güncellendi.');
    };

    if (!visible) return null;

    const preview = findLineupPreview(lineupDetail);
    const publishedPreview = normalizePublishedLineups(lineupDetail?.published || null);
    const settings = lineupDetail?.settings || overview?.settings || {
        autoPublishLineups: false,
        autoPushLineups: false
    };

    const pages: Record<AdminTab, ReactNode> = {
        overview: (
            <AdminSitePanel
                overview={overview}
                whiteKitEnabled={whiteKitEnabled}
                seasonStartYear={dataSeasonStartYear}
                seasonOptions={dataSeasonOptions}
                busy={busy}
                onSeasonChange={setDataSeasonStartYear}
                onWhiteKitChange={(enabled) => void updateWhiteKit(enabled)}
                onSourceChange={(resource, mode) => void updateDataSource(resource, mode)}
                onRefresh={(resource) => void refreshDataCache(resource)}
            />
        ),
        lineups: (
            <AdminLineupPanel
                matches={uniqueMatches}
                selectedMatchId={selectedMatchId}
                detail={lineupDetail}
                settings={settings}
                preview={preview}
                isPublished={Boolean(publishedPreview)}
                draft={draft}
                editorOpen={lineupEditorOpen}
                busy={busy}
                refreshing={lineupRefreshing}
                onSelectMatch={(matchId) => {
                    setSelectedMatchId(matchId);
                    setLineupEditorOpen(false);
                }}
                onSettingsChange={(next) => void updateSettings(next)}
                onRefresh={() => void refreshLineupStatus(selectedMatchId, true)}
                onEditorOpenChange={setLineupEditorOpen}
                onDraftChange={setDraft}
                onSaveDraft={() => void saveDraft()}
                onPublish={(mode) => void publish(mode)}
                onRelease={() => void release()}
                onUnpublish={() => void unpublish()}
            />
        ),
        'player-status': (
            <>
                {ADMIN_STATUS_PREVIEW_MODE && (
                    <p className="pt-3 text-[13px] font-semibold text-[var(--app-accent-ink)]">Deneme modu, siteye bir şey gitmez</p>
                )}
                <AdminPlayerStatusManager
                    state={playerStatusState}
                    squad={squad}
                    busy={busy}
                    onSave={savePlayerStatuses}
                    onPublish={publishPlayerStatuses}
                    onRefreshCards={refreshCards}
                    onAdjustCards={adjustCards}
                />
            </>
        ),
        usage: <AdminUsagePanel />,
    };

    return (
        <ModalViewport onClose={onClose} pullToClose={false} className={`settings-backdrop settings-screen-viewport fixed inset-0 flex items-center justify-center ${ADMIN_PANEL_LAYER} animate-fadeIn`} role="dialog" aria-modal="true" aria-label="Yönetim">
            <div className="settings-screen w-full max-w-2xl !bg-[var(--app-surface)]">
                <header className="flex shrink-0 items-center justify-between py-1 pl-4 pr-1">
                    <h2 className="text-xl font-extrabold">Yönetim</h2>
                    <CloseButton onClick={onClose} />
                </header>

                <div className="page-tabs !mx-0 shrink-0" role="tablist" aria-label="Yönetim bölümleri">
                    {ADMIN_TABS.map(({ id, label }) => (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={(arrivingTab ?? tab) === id}
                            onClick={() => openTab(id)}
                            disabled={ADMIN_STATUS_PREVIEW_MODE && id !== 'player-status'}
                            className="page-tab"
                        >
                            <span>{label}</span>
                        </button>
                    ))}
                </div>

                {(error || notice || busy) && (
                    <p
                        role={error ? 'alert' : 'status'}
                        className={`shrink-0 border-b border-[var(--app-border)] px-4 py-2.5 text-[13px] font-semibold ${error ? 'text-red-300' : notice ? 'text-emerald-300' : 'text-[var(--app-muted)]'}`}
                    >
                        {error || notice || 'Bekle...'}
                    </p>
                )}

                <div className="min-h-0 flex-1 overflow-hidden [&_.page-section]:!bg-transparent">
                    <SwipePager
                        pages={ADMIN_TABS
                            .filter(({ id }) => !ADMIN_STATUS_PREVIEW_MODE || id === 'player-status')
                            .map(({ id }) => ({ id, content: pages[id] }))}
                        active={tab}
                        onChange={openTab}
                        onSettle={setArrivingTab}
                        prepare={false}
                        ownScroll
                        pageClassName="px-4 pb-6"
                    />
                </div>
            </div>
        </ModalViewport>
    );
};

export default AdminPanel;
