import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { onValue, ref } from 'firebase/database';
import { Award, ChevronRight, History, Trophy } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import { useShowMore } from '../hooks/useShowMore';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';
import { getSignInErrorMessage } from '../utils/authHelpers';
import PillSelect from './PillSelect';
import SectionTabs from './SectionTabs';
import ShowMoreButton from './ShowMoreButton';
import SkeletonCard from './statistics/SkeletonCard';
import PredictionHowTo from './PredictionHowTo';
import ScorePrediction from './ScorePrediction';
import XiPredictionCard from './XiPredictionCard';
import RankPredictionCard from './RankPredictionCard';
import FanProfileSheet from './FanProfileSheet';
import PredictionBadgeIcon, { StreakIcon } from './PredictionBadgeIcon';
import { useCareerStats } from '../hooks/useCareerStats';
import { formatSeasonLabel, getCurrentSeasonStartYear, getRecentSeasonOptions } from '../utils/seasons';
import {
    CAREER_BADGES,
    PREDICTION_BADGES,
    PREDICTION_LEAGUE_FIRST_SEASON,
    earnedBadges,
    formatMonthKey,
    getRecentMonthKeys,
    rankLeaderboard,
    type CareerStats,
    type RankedEntry
} from '../utils/predictions';
import { localizeTeamName } from '../utils/localize';
import { buildOverallTable, formatPoints, rankXiLeaderboard, type RankedXiEntry } from '../utils/xiPredictions';
import type { MatchData, PredictionHistoryEntry, PredictionLeaderboardEntry, RankHistoryEntry, RankLeaderboardEntry, XiHistoryEntry, XiLeaderboardEntry } from '../types';

const COLLAPSED_COUNT = 10;
const EXPANDED_COUNT = 50;
const HISTORY_PREVIEW_COUNT = 5;
const SEASON_TAB = 'season';

interface TableRow {
    uid: string;
    rank: number;
    name: string;
    points: number;
    /** Extra line under the name; the overall table keeps its split in the fan's profile. */
    detail?: string;
    badgeEntry?: RankedEntry;
}

const Row = ({ row, highlight, onOpen }: { row: TableRow; highlight: boolean; onOpen: (row: TableRow) => void }) => {
    const entry = row.badgeEntry;
    const badges = entry ? earnedBadges(entry) : [];
    return (
        <li className={`border-b border-white/5 last:border-0 ${highlight ? 'rounded-lg bg-white/5' : ''}`}>
            <button type="button" onClick={() => onOpen(row)} aria-haspopup="dialog" className="flex min-h-12 w-full items-center gap-3 px-1 py-2.5 text-left">
                <span className={`min-w-6 shrink-0 text-center text-sm font-semibold tabular-nums ${row.rank <= 3 ? 'text-yellow-400' : 'text-slate-400'}`}>{row.rank}</span>
                <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-white">
                        <span className="truncate">{row.name}</span>
                        {highlight && <span className="shrink-0 text-xs font-semibold text-yellow-400">Sen</span>}
                        {badges.slice(-1).map((badge) => (
                            <PredictionBadgeIcon key={badge.id} badgeId={badge.id} size={20} title={badge.label} />
                        ))}
                        {entry && entry.streak >= 2 && (
                            <span
                                className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold tabular-nums text-yellow-400"
                                title={`${entry.streak} maçtır sonucu biliyor`}
                            >
                                <StreakIcon className="h-3 w-3" aria-hidden="true" />
                                {entry.streak}
                                <span className="sr-only"> maçlık seri</span>
                            </span>
                        )}
                    </span>
                    {row.detail && <span className="block truncate text-xs text-slate-400">{row.detail}</span>}
                </span>
                <span className="shrink-0 text-base font-bold tabular-nums text-yellow-400">{formatPoints(row.points)}</span>
                <ChevronRight className="-ml-2 h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
            </button>
        </li>
    );
};

interface HistoryItem {
    key: string;
    kickoffAt: number | null;
    points: number;
    title: ReactNode;
    detail: string;
}

const toList = <T,>(value: unknown): Array<[string, Partial<T>]> => Object.entries(
    (value && typeof value === 'object' ? value : {}) as Record<string, Partial<T>>
);

const teamNames = (opponentName: string, fenerbahceIsHome: boolean) => {
    const opponent = localizeTeamName(opponentName);
    return fenerbahceIsHome ? ['Fenerbahçe', opponent] : [opponent, 'Fenerbahçe'];
};

const toScoreHistory = (value: unknown): HistoryItem[] => toList<PredictionHistoryEntry>(value).map(([matchId, entry]) => {
    const home = entry?.fenerbahceIsHome !== false;
    const [homeName, awayName] = teamNames(String(entry?.opponentName || 'Rakip'), home);
    return {
        key: `score-${matchId}`,
        kickoffAt: Number(entry?.kickoffAt) || null,
        points: Number(entry?.points) || 0,
        title: <>{homeName} <span className="font-bold tabular-nums">{formatPair(Number(entry?.actualFenerbahce) || 0, Number(entry?.actualOpponent) || 0, home)}</span> {awayName}</>,
        detail: `Skor tahminin ${formatPair(Number(entry?.fenerbahce) || 0, Number(entry?.opponent) || 0, home)}${entry?.extraTimeScore ? ' · 90 dakika sonucu' : ''}`
    };
});

const toXiHistory = (value: unknown): HistoryItem[] => toList<XiHistoryEntry>(value).map(([matchId, entry]) => {
    const [homeName, awayName] = teamNames(String(entry?.opponentName || 'Rakip'), entry?.fenerbahceIsHome !== false);
    return {
        key: `xi-${matchId}`,
        kickoffAt: Number(entry?.kickoffAt) || null,
        points: Number(entry?.points) || 0,
        title: <>{homeName} - {awayName}</>,
        detail: `İlk 11 tahminin ${Number(entry?.correct) || 0}/11 doğru`
    };
});

const toRankHistory = (value: unknown): HistoryItem[] => toList<RankHistoryEntry>(value).map(([id, entry]) => ({
    key: `rank-${id}`,
    kickoffAt: Number(entry?.scoredAt) || null,
    points: Number(entry?.points) || 0,
    title: <>{formatSeasonLabel(Number(entry?.seasonStartYear))} sezonu <span className="font-bold">{Number(entry?.actualRank)}.</span> bitti</>,
    detail: `${entry?.round === 'winter' ? 'Şubat' : 'Eylül'} tahminin ${Number(entry?.rank)}.`
}));

const formatPair = (fenerbahce: number, opponent: number, fenerbahceIsHome: boolean) => (
    fenerbahceIsHome ? `${fenerbahce}-${opponent}` : `${opponent}-${fenerbahce}`
);

const formatDate = (timestamp: number | null) => (timestamp
    ? new Date(timestamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' })
    : '');

const PredictionHistory = ({ uid }: { uid: string }) => {
    const [scoreItems, setScoreItems] = useState<HistoryItem[] | null>(null);
    const [xiItems, setXiItems] = useState<HistoryItem[]>([]);
    const [rankItems, setRankItems] = useState<HistoryItem[]>([]);
    const showMore = useShowMore();

    useEffect(() => onValue(
        ref(database, `predictions/history/${uid}`),
        (snapshot) => setScoreItems(toScoreHistory(snapshot.val())),
        () => setScoreItems([])
    ), [uid]);

    useEffect(() => onValue(
        ref(database, `predictions/xiHistory/${uid}`),
        (snapshot) => setXiItems(toXiHistory(snapshot.val())),
        () => setXiItems([])
    ), [uid]);

    useEffect(() => onValue(
        ref(database, `predictions/rankHistory/${uid}`),
        (snapshot) => setRankItems(toRankHistory(snapshot.val())),
        () => setRankItems([])
    ), [uid]);

    if (scoreItems === null) return null;
    const items = [...scoreItems, ...xiItems, ...rankItems].sort((left, right) => (right.kickoffAt ?? 0) - (left.kickoffAt ?? 0));
    const visible = showMore.expanded ? items : items.slice(0, HISTORY_PREVIEW_COUNT);

    return (
        <section className="page-section" aria-label="Tahminlerim">
            <div className="mb-3 flex items-center gap-3">
                <div className="rounded-full bg-white/10 p-2 text-yellow-400">
                    <History className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                    <h3 className="text-base font-bold text-white">Tahminlerim</h3>
                    <p className="text-xs text-slate-400">
                        {items.length > 0
                            ? `${items.length} tahmin · ${items.reduce((sum, item) => sum + item.points, 0)} puan`
                            : 'Puanlanan tahminlerin burada listelenir.'}
                    </p>
                </div>
            </div>
            {items.length > 0 && (
                <ul>
                    {visible.map((item) => (
                        <li key={item.key} className="flex items-center gap-3 border-b border-white/5 px-1 py-2.5 last:border-0">
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-white">{item.title}</p>
                                <p className="text-xs text-slate-400">{formatDate(item.kickoffAt)} · {item.detail}</p>
                            </div>
                            <span className={`shrink-0 text-base font-bold tabular-nums ${item.points > 0 ? 'text-yellow-400' : 'text-slate-400'}`}>
                                +{item.points}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            {items.length > HISTORY_PREVIEW_COUNT && (
                <ShowMoreButton {...showMore} />
            )}
        </section>
    );
};

const BadgeGrid = ({ badges, earned, counts = {} }: {
    badges: Array<{ id: string; label: string; description: string }>;
    earned: Set<string>;
    counts?: Record<string, number>;
}) => (
    <ul className="grid grid-cols-3 gap-x-2 gap-y-4 pt-1">
        {badges.map((badge) => {
            const has = earned.has(badge.id);
            return (
                <li key={badge.id} className="flex flex-col items-center text-center">
                    <PredictionBadgeIcon badgeId={badge.id} earned={has} size={48} count={counts[badge.id]} />
                    <p className={`mt-2 text-xs font-bold ${has ? 'text-white' : 'text-slate-400'}`}>{badge.label}</p>
                    <p className="mt-0.5 text-balance text-xs leading-snug text-slate-400">{badge.description}</p>
                    <span className="sr-only">{has ? 'Kazanıldı' : 'Henüz kazanılmadı'}</span>
                </li>
            );
        })}
    </ul>
);

const BadgeGroupTitle = ({ title, detail }: { title: string; detail: string }) => (
    <div className="mb-2 flex items-baseline justify-between gap-2 border-b border-white/5 pb-1.5">
        <p className="text-sm font-bold text-white">{title}</p>
        <p className="truncate text-xs text-slate-400">{detail}</p>
    </div>
);

const BadgePanel = ({ entry, career }: { entry?: RankedEntry; career: CareerStats | null }) => {
    const seasonEarned = new Set(entry ? earnedBadges(entry).map((badge) => badge.id) : []);
    const careerEarned = new Set(career ? CAREER_BADGES.filter((badge) => badge.earned(career)).map((badge) => badge.id) : []);
    const streakLine = entry
        ? entry.streak >= 2 ? `${entry.streak} maçtır sonucu biliyorsun` : `En uzun serin: ${entry.bestStreak} maç`
        : 'Bu sezon henüz puanlanan tahminin yok';
    return (
        <section className="page-section" aria-label="Rozetlerin">
            <div className="mb-3 flex items-center gap-3">
                <div className="rounded-full bg-white/10 p-2 text-yellow-400">
                    <Award className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                    <h3 className="text-base font-bold text-white">Rozetlerin</h3>
                    <p className="flex items-center gap-1 text-xs text-slate-400">
                        {entry && entry.streak >= 2 && <StreakIcon className="h-3.5 w-3.5 text-yellow-400" aria-hidden="true" />}
                        {streakLine}
                    </p>
                </div>
            </div>
            <BadgeGroupTitle title="Bu sezon" detail="Her sezon sıfırdan" />
            <BadgeGrid badges={PREDICTION_BADGES} earned={seasonEarned} />
            {career && (
                <div className="mt-5">
                    <BadgeGroupTitle
                        title="Kariyer"
                        detail={`${career.played} maç · ${career.points} puan · ${career.exact} tam skor`}
                    />
                    <BadgeGrid badges={CAREER_BADGES} earned={careerEarned} counts={{ 'career-champion': career.titles }} />
                </div>
            )}
        </section>
    );
};

type GameTab = 'overall' | 'score' | 'xi';

const GAME_TABS: Array<{ id: GameTab; label: string }> = [
    { id: 'overall', label: 'Genel' },
    { id: 'score', label: 'Skor' },
    { id: 'xi', label: 'İlk 11' }
];

const toScoreRows = (entries: RankedEntry[], withBadges: boolean): TableRow[] => entries.map((entry) => ({
    uid: entry.uid,
    rank: entry.rank,
    name: entry.name,
    points: entry.points,
    detail: `${entry.exact} tam skor`,
    badgeEntry: withBadges ? entry : undefined
}));

const toXiRows = (entries: RankedXiEntry[]): TableRow[] => entries.map((entry) => ({
    uid: entry.uid,
    rank: entry.rank,
    name: entry.name,
    points: entry.points,
    detail: `en iyi ${entry.best}/11`
}));

const useTable = <T,>(path: string, rank: (value: never) => T[]) => {
    const [state, setState] = useState<{ path: string; entries: T[] | null; error: boolean }>({ path, entries: null, error: false });
    useEffect(() => onValue(
        ref(database, path),
        (snapshot) => setState({ path, entries: rank(snapshot.val() as never), error: false }),
        () => setState({ path, entries: null, error: true })
    ), [path, rank]);
    return state.path === path ? state : { path, entries: null, error: false };
};

const rankScore = (value: Record<string, Partial<PredictionLeaderboardEntry>> | null) => rankLeaderboard(value);
const rankXi = (value: Record<string, Partial<XiLeaderboardEntry>> | null) => rankXiLeaderboard(value);

interface PredictionLeagueProps {
    /** The next match, so fans can predict straight from this tab. */
    matchData?: MatchData | null;
    onOpenBuilder?: () => void;
}

const PredictionLeague = ({ matchData = null, onOpenBuilder }: PredictionLeagueProps) => {
    const { user, loading: authLoading, signInWithGoogle } = useAuth();
    const [showSignIn, setShowSignIn] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const closeSignIn = () => {
        setShowSignIn(false);
        setAuthError(null);
    };
    const [seasonStartYear, setSeasonStartYear] = useState(() => getCurrentSeasonStartYear());
    const seasonOptions = useMemo(
        () => getRecentSeasonOptions().filter((option) => option.startYear >= PREDICTION_LEAGUE_FIRST_SEASON),
        []
    );
    const monthKeys = useMemo(() => getRecentMonthKeys(), []);
    const [game, setGame] = useState<GameTab>('overall');
    const [tab, setTab] = useState<string>(SEASON_TAB);
    const showMore = useShowMore();
    const [profile, setProfile] = useState<TableRow | null>(null);
    const tableRef = useRef<HTMLElement>(null);
    const isSeason = tab === SEASON_TAB;

    const seasonScore = useTable(`predictions/leaderboard/${seasonStartYear}`, rankScore);
    const periodScore = useTable(isSeason ? `predictions/leaderboard/${seasonStartYear}` : `predictions/monthly/${tab}`, rankScore);
    const periodXi = useTable(isSeason ? `predictions/xiLeaderboard/${seasonStartYear}` : `predictions/xiMonthly/${tab}`, rankXi);

    const [finalRank, setFinalRank] = useState<{ season: number; table: Record<string, Partial<RankLeaderboardEntry>> } | null>(null);
    useEffect(() => onValue(
        ref(database, `predictions/rankLeaderboard/${seasonStartYear}`),
        (snapshot) => setFinalRank({ season: seasonStartYear, table: snapshot.val() || {} }),
        () => setFinalRank(null)
    ), [seasonStartYear]);
    // Season-end points belong to the whole season, never to a single month.
    const finalRankTable = isSeason && finalRank?.season === seasonStartYear ? finalRank.table : undefined;

    const tables: Record<GameTab, TableRow[] | null> = useMemo(() => {
        const score = periodScore.entries ? toScoreRows(periodScore.entries, isSeason) : null;
        const xi = periodXi.entries ? toXiRows(periodXi.entries) : null;
        if (!periodScore.entries || !periodXi.entries) return { overall: null, score, xi };
        const badgeEntries = new Map(periodScore.entries.map((entry) => [entry.uid, entry]));
        const overall = buildOverallTable(periodScore.entries, periodXi.entries, finalRankTable).map((entry) => ({
            uid: entry.uid,
            rank: entry.rank,
            name: entry.name,
            points: entry.points,
            badgeEntry: isSeason ? badgeEntries.get(entry.uid) : undefined
        }));
        return { overall, score, xi };
    }, [isSeason, periodScore.entries, periodXi.entries, finalRankTable]);
    const errors: Record<GameTab, boolean> = { score: periodScore.error, xi: periodXi.error, overall: periodScore.error || periodXi.error };
    const rows = tables[game];
    const error = errors[game];
    const own = user ? (rows || []).find((row) => row.uid === user.uid) : undefined;
    const ownSeason = user ? (seasonScore.entries || []).find((entry) => entry.uid === user.uid) : undefined;
    const career = useCareerStats(user?.uid);
    const seasonId = (startYear: number) => `${SEASON_TAB}-${startYear}`;
    const openPeriod = (id: string) => {
        const season = seasonOptions.find(({ startYear }) => seasonId(startYear) === id);
        if (season) setSeasonStartYear(season.startYear);
        setTab(season ? SEASON_TAB : id);
    };
    const hintOf = (id: GameTab) => id === 'overall'
        ? `Skor puanı + İlk 11 puanının yarısı${isSeason ? ' + sezon sonu tahmini' : ''}`
        : id === 'score' ? 'Tam skor 3 puan, doğru sonuç 1 puan' : 'Doğru oyuncu başına 1 puan, 9+ ve 11/11 bonuslu';
    const emptyText = isSeason
        ? 'Bu sezon henüz puanlanan tahmin yok. Sıradaki maç için ilk tahmini sen yap.'
        : `${formatMonthKey(tab)} ayında henüz puanlanan tahmin yok.`;

    const renderTable = (id: GameTab) => {
        const list = tables[id];
        if (!list && !errors[id]) return <SkeletonCard lines={4} />;
        const top = (list ?? []).slice(0, showMore.expanded ? EXPANDED_COUNT : COLLAPSED_COUNT);
        const ownRow = user ? list?.find((row) => row.uid === user.uid) : undefined;
        const ownOutsideTop = ownRow && !top.includes(ownRow);
        return (
            <>
                <p className="mb-2 mt-2 px-1 text-xs text-slate-400">{hintOf(id)}</p>
                {errors[id] ? (
                    <p className="text-xs text-rose-300">Tahmin Ligi yüklenemedi.</p>
                ) : top.length === 0 ? (
                    <p className="text-xs text-slate-400">{emptyText}</p>
                ) : (
                    <ol>
                        {top.map((row) => <Row key={row.uid} row={row} highlight={row.uid === user?.uid} onOpen={setProfile} />)}
                        {ownOutsideTop && (
                            <>
                                <li className="py-1 text-center text-xs text-slate-600" aria-hidden="true">⋯</li>
                                <Row row={ownRow} highlight onOpen={setProfile} />
                            </>
                        )}
                    </ol>
                )}
                {!errors[id] && (list ?? []).length > COLLAPSED_COUNT && (
                    <ShowMoreButton {...showMore} />
                )}
            </>
        );
    };

    return (
        <div className="pb-6">
            <PredictionHowTo />

            {matchData && (
                <>
                    <div className="empty:hidden">
                        <ScorePrediction matchData={null} />
                    </div>
                    <div className="empty:hidden">
                        <XiPredictionCard matchData={null} />
                    </div>
                    <div className="empty:hidden">
                        <ScorePrediction matchData={matchData} showResult={false} showHowTo={false} />
                    </div>
                    <div className="empty:hidden">
                        <XiPredictionCard matchData={matchData} showResult={false} onOpenBuilder={onOpenBuilder} />
                    </div>
                </>
            )}
            <RankPredictionCard />

            <section ref={tableRef} className="page-section" aria-label="Tahmin Ligi sıralaması">
                <div className="mb-3 flex items-center gap-3">
                    <div className="rounded-full bg-white/10 p-2 text-yellow-400">
                        <Trophy className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h3 className="text-base font-bold text-white">Sıralama</h3>
                        <p className="text-xs text-slate-400">
                            {!user && !authLoading && rows !== null ? (
                                <button type="button" onClick={() => setShowSignIn(true)} className="tap-area relative text-left font-semibold text-yellow-400">Sıranı görmek için giriş yap</button>
                            ) : rows === null && !error ? '\u00A0' : own ? `Sıran: ${own.rank}. · ${formatPoints(own.points)} puan` : user ? 'Bu tabloda henüz puanın yok' : '\u00A0'}
                        </p>
                    </div>
                    <PillSelect label="Tablo dönemi" value={isSeason ? seasonId(seasonStartYear) : tab} onChange={openPeriod} className="w-28 shrink-0">
                        {seasonOptions.map(({ startYear, label }) => (
                            <option key={startYear} value={seasonId(startYear)} className="bg-[#040919] text-white">{seasonOptions.length > 1 ? label : 'Sezon'}</option>
                        ))}
                        {monthKeys.map((key) => (
                            <option key={key} value={key} className="bg-[#040919] text-white">{formatMonthKey(key)}</option>
                        ))}
                    </PillSelect>
                </div>
                {rows === null && !error
                    ? <div className="h-80 animate-pulse rounded-2xl bg-white/5" aria-label="Tablo yükleniyor" />
                    : <SectionTabs label="Tablo türü" tabs={GAME_TABS} value={game} onChange={setGame} renderTab={renderTable} areaRef={tableRef} className="px-1" />}
            </section>

            {(ownSeason || career) && <BadgePanel entry={ownSeason} career={career} />}
            {user && <PredictionHistory uid={user.uid} />}
            <GoogleSignInModal
                open={showSignIn}
                title="Tahmin Ligi"
                heading="Sıranı görmek için giriş yap"
                description="Google hesabınla giriş yap, tahminlerinle Tahmin Ligi’nde yarış."
                icon={<Trophy className="h-8 w-8 text-yellow-400" />}
                authError={authError}
                onClose={closeSignIn}
            >
                <GoogleSignInButton
                    onClick={async () => {
                        try {
                            if (await signInWithGoogle() !== 'cancelled') closeSignIn();
                        } catch (signInError) {
                            setAuthError(getSignInErrorMessage(signInError));
                        }
                    }}
                />
            </GoogleSignInModal>
            {profile && (
                <FanProfileSheet
                    uid={profile.uid}
                    name={profile.name}
                    seasonStartYear={seasonStartYear}
                    onClose={() => setProfile(null)}
                />
            )}
        </div>
    );
};

export default PredictionLeague;
