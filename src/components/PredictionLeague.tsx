import { useEffect, useMemo, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { Award, History, Trophy } from 'lucide-react';
import { database } from '../firebase';
import { useAuth } from '../contexts/authContextDef';
import SeasonSelector from './SeasonSelector';
import SkeletonCard from './statistics/SkeletonCard';
import PredictionHowTo from './PredictionHowTo';
import PredictionBadgeIcon, { StreakIcon } from './PredictionBadgeIcon';
import { getCurrentSeasonStartYear, getRecentSeasonOptions } from '../utils/seasons';
import {
    CAREER_BADGES,
    PREDICTION_BADGES,
    PREDICTION_LEAGUE_FIRST_SEASON,
    buildCareerStats,
    earnedBadges,
    formatMonthKey,
    getRecentMonthKeys,
    rankLeaderboard,
    type CareerStats,
    type RankedEntry
} from '../utils/predictions';
import { localizeTeamName } from '../utils/localize';
import type { PredictionHistoryEntry, PredictionLeaderboardEntry } from '../types';

const TOP_COUNT = 20;
const HISTORY_PREVIEW_COUNT = 5;
const SEASON_TAB = 'season';

const Row = ({ entry, highlight, showBadges }: { entry: RankedEntry; highlight: boolean; showBadges: boolean }) => {
    const badges = showBadges ? earnedBadges(entry) : [];
    return (
        <li className={`flex items-center gap-3 border-b border-white/5 px-1 py-2 last:border-0 ${highlight ? 'rounded-lg bg-yellow-400/10' : ''}`}>
            <span className={`w-6 text-right text-xs font-black ${entry.rank <= 3 ? 'text-yellow-400' : 'text-slate-500'}`}>{entry.rank}</span>
            <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-white">
                <span className="truncate">{entry.name}</span>
                {highlight && <span className="shrink-0 text-[10px] font-bold text-yellow-300">Sen</span>}
                {badges.slice(-1).map((badge) => (
                    <PredictionBadgeIcon key={badge.id} badgeId={badge.id} size={20} title={badge.label} />
                ))}
                {entry.streak >= 2 && (
                    <span
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-1.5 py-0.5 text-[10px] font-black tabular-nums text-yellow-300"
                        title={`${entry.streak} maçtır sonucu biliyor`}
                    >
                        <StreakIcon className="h-3 w-3" aria-hidden="true" />
                        {entry.streak}
                        <span className="sr-only"> maçlık seri</span>
                    </span>
                )}
            </span>
            <span className="w-14 text-right text-[11px] text-slate-500">{entry.exact} tam</span>
            <span className="w-12 text-right text-sm font-black text-yellow-400">{entry.points}</span>
        </li>
    );
};

const toHistory = (value: unknown): PredictionHistoryEntry[] => Object.entries((value && typeof value === 'object' ? value : {}) as Record<string, Partial<PredictionHistoryEntry>>)
    .map(([matchId, entry]) => ({
        matchId,
        fenerbahce: Number(entry?.fenerbahce) || 0,
        opponent: Number(entry?.opponent) || 0,
        actualFenerbahce: Number(entry?.actualFenerbahce) || 0,
        actualOpponent: Number(entry?.actualOpponent) || 0,
        points: Number(entry?.points) || 0,
        exact: Boolean(entry?.exact),
        opponentName: String(entry?.opponentName || 'Rakip'),
        fenerbahceIsHome: entry?.fenerbahceIsHome !== false,
        kickoffAt: Number(entry?.kickoffAt) || null
    }))
    .sort((left, right) => (right.kickoffAt ?? 0) - (left.kickoffAt ?? 0));

const formatPair = (fenerbahce: number, opponent: number, fenerbahceIsHome: boolean) => (
    fenerbahceIsHome ? `${fenerbahce}-${opponent}` : `${opponent}-${fenerbahce}`
);

const formatDate = (timestamp: number | null) => (timestamp
    ? new Date(timestamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' })
    : '');

const PredictionHistory = ({ uid }: { uid: string }) => {
    const [items, setItems] = useState<PredictionHistoryEntry[] | null>(null);
    const [expanded, setExpanded] = useState(false);

    useEffect(() => onValue(
        ref(database, `predictions/history/${uid}`),
        (snapshot) => setItems(toHistory(snapshot.val())),
        () => setItems([])
    ), [uid]);

    if (items === null) return null;
    const visible = expanded ? items : items.slice(0, HISTORY_PREVIEW_COUNT);

    return (
        <section className="glass-panel rounded-2xl p-4" aria-label="Tahminlerim">
            <div className="mb-3 flex items-center gap-3">
                <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                    <History className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                    <h3 className="text-base font-bold text-white">Tahminlerim</h3>
                    <p className="text-xs text-slate-400">
                        {items.length > 0
                            ? `${items.length} maç · ${items.reduce((sum, item) => sum + item.points, 0)} puan`
                            : 'Puanlanan tahminlerin burada listelenir.'}
                    </p>
                </div>
            </div>
            {items.length > 0 && (
                <ul>
                    {visible.map((item) => {
                        const homeName = item.fenerbahceIsHome ? 'Fenerbahçe' : localizeTeamName(item.opponentName);
                        const awayName = item.fenerbahceIsHome ? localizeTeamName(item.opponentName) : 'Fenerbahçe';
                        return (
                            <li key={item.matchId} className="flex items-center gap-3 border-b border-white/5 px-1 py-2 last:border-0">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm text-white">
                                        {homeName} <span className="font-black">{formatPair(item.actualFenerbahce, item.actualOpponent, item.fenerbahceIsHome)}</span> {awayName}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                        {formatDate(item.kickoffAt)} · Tahminin {formatPair(item.fenerbahce, item.opponent, item.fenerbahceIsHome)}
                                    </p>
                                </div>
                                <span className={`shrink-0 rounded-lg px-2 py-1 text-xs font-black ${item.points > 0 ? 'bg-green-500/15 text-green-300' : 'bg-white/5 text-slate-400'}`}>
                                    +{item.points}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
            {items.length > HISTORY_PREVIEW_COUNT && (
                <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    className="mt-2 min-h-9 w-full text-xs font-semibold text-yellow-300 transition-colors hover:text-yellow-200"
                >
                    {expanded ? 'Daha az göster' : `Tümünü göster (${items.length})`}
                </button>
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
                    <p className={`mt-2 text-xs font-bold ${has ? 'text-white' : 'text-slate-500'}`}>{badge.label}</p>
                    <p className="mt-0.5 text-[10px] leading-snug text-slate-500">{badge.description}</p>
                    <span className="sr-only">{has ? 'Kazanıldı' : 'Henüz kazanılmadı'}</span>
                </li>
            );
        })}
    </ul>
);

const BadgeGroupTitle = ({ title, detail }: { title: string; detail: string }) => (
    <div className="mb-2 flex items-baseline justify-between gap-2 border-b border-white/5 pb-1.5">
        <p className="text-[11px] font-black tracking-wider text-yellow-400">{title}</p>
        <p className="truncate text-[11px] text-slate-500">{detail}</p>
    </div>
);

const BadgePanel = ({ entry, career }: { entry?: RankedEntry; career: CareerStats | null }) => {
    const seasonEarned = new Set(entry ? earnedBadges(entry).map((badge) => badge.id) : []);
    const careerEarned = new Set(career ? CAREER_BADGES.filter((badge) => badge.earned(career)).map((badge) => badge.id) : []);
    const streakLine = entry
        ? entry.streak >= 2 ? `${entry.streak} maçtır sonucu biliyorsun` : `En uzun serin: ${entry.bestStreak} maç`
        : 'Bu sezon henüz puanlanan tahminin yok';
    return (
        <section className="glass-panel rounded-2xl p-4" aria-label="Rozetlerin">
            <div className="mb-3 flex items-center gap-3">
                <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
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
            <BadgeGroupTitle title="BU SEZON" detail="Her sezon sıfırdan" />
            <BadgeGrid badges={PREDICTION_BADGES} earned={seasonEarned} />
            {career && (
                <div className="mt-5">
                    <BadgeGroupTitle
                        title="KARİYER"
                        detail={`${career.played} maç · ${career.points} puan · ${career.exact} tam skor`}
                    />
                    <BadgeGrid badges={CAREER_BADGES} earned={careerEarned} counts={{ 'career-champion': career.titles }} />
                </div>
            )}
        </section>
    );
};

/** Follows every season table since the league started, for career badges. */
const useCareerStats = (uid: string | undefined): CareerStats | null => {
    const [tables, setTables] = useState<Record<number, RankedEntry[]>>({});
    const currentSeason = getCurrentSeasonStartYear();

    useEffect(() => {
        if (!uid) return;
        const unsubscribes: Array<() => void> = [];
        for (let year = PREDICTION_LEAGUE_FIRST_SEASON; year <= currentSeason; year += 1) {
            unsubscribes.push(onValue(
                ref(database, `predictions/leaderboard/${year}`),
                (snapshot) => setTables((current) => ({
                    ...current,
                    [year]: rankLeaderboard(snapshot.val() as Record<string, Partial<PredictionLeaderboardEntry>> | null)
                })),
                () => undefined
            ));
        }
        return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
    }, [uid, currentSeason]);

    return useMemo(() => {
        if (!uid) return null;
        const seasons = Object.entries(tables).map(([year, entries]) => ({ startYear: Number(year), entries }));
        const career = buildCareerStats(seasons, uid, currentSeason);
        return career.played > 0 ? career : null;
    }, [tables, uid, currentSeason]);
};

const PredictionLeague = () => {
    const { user } = useAuth();
    const [seasonStartYear, setSeasonStartYear] = useState(() => getCurrentSeasonStartYear());
    const seasonOptions = useMemo(
        () => getRecentSeasonOptions().filter((option) => option.startYear >= PREDICTION_LEAGUE_FIRST_SEASON),
        []
    );
    const monthKeys = useMemo(() => getRecentMonthKeys(), []);
    const [tab, setTab] = useState<string>(SEASON_TAB);
    const [entries, setEntries] = useState<RankedEntry[] | null>(null);
    const [seasonEntries, setSeasonEntries] = useState<RankedEntry[] | null>(null);
    const [error, setError] = useState(false);
    const isSeason = tab === SEASON_TAB;

    useEffect(() => {
        setSeasonEntries(null);
        return onValue(
            ref(database, `predictions/leaderboard/${seasonStartYear}`),
            (snapshot) => setSeasonEntries(rankLeaderboard(snapshot.val() as Record<string, Partial<PredictionLeaderboardEntry>> | null)),
            () => setError(true)
        );
    }, [seasonStartYear]);

    useEffect(() => {
        setError(false);
        if (isSeason) {
            setEntries(seasonEntries);
            return;
        }
        setEntries(null);
        return onValue(
            ref(database, `predictions/monthly/${tab}`),
            (snapshot) => setEntries(rankLeaderboard(snapshot.val() as Record<string, Partial<PredictionLeaderboardEntry>> | null)),
            () => setError(true)
        );
    }, [isSeason, tab, seasonEntries]);

    const top = (entries || []).slice(0, TOP_COUNT);
    const own = user ? (entries || []).find((entry) => entry.uid === user.uid) : undefined;
    const ownOutsideTop = own && !top.some((entry) => entry.uid === own.uid);
    const ownSeason = user ? (seasonEntries || []).find((entry) => entry.uid === user.uid) : undefined;
    const career = useCareerStats(user?.uid);
    const tabs = [
        { id: SEASON_TAB, label: 'Sezon' },
        ...monthKeys.map((key) => ({ id: key, label: formatMonthKey(key) }))
    ];
    const emptyText = isSeason
        ? 'Bu sezon henüz puanlanan tahmin yok. Ana ekrandaki Skor Tahmini kartından ilk tahmini sen yap.'
        : `${formatMonthKey(tab)} ayında henüz puanlanan tahmin yok.`;

    return (
        <div className="min-h-screen space-y-4 pb-24">
            <div className="flex items-center justify-between gap-3 px-1 pb-0.5">
                <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">Tahmin Ligi</p>
                    <p className="text-[11px] text-slate-500">Tam skor 3 puan, doğru sonuç 1 puan.</p>
                </div>
                {isSeason && seasonOptions.length > 1 && (
                    <SeasonSelector
                        value={seasonStartYear}
                        options={seasonOptions}
                        onChange={setSeasonStartYear}
                        minimal
                        className="shrink-0"
                    />
                )}
            </div>

            <PredictionHowTo />

            <div className="flex gap-5 border-b border-white/5 px-1" role="tablist" aria-label="Tablo dönemi">
                {tabs.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === item.id}
                        onClick={() => setTab(item.id)}
                        className={`relative pb-2 text-xs font-medium tracking-wide transition-all duration-200 ${tab === item.id ? 'text-yellow-300' : 'text-slate-500 hover:text-slate-400'}`}
                    >
                        {item.label}
                        {tab === item.id && <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-yellow-400" />}
                    </button>
                ))}
            </div>

            {entries === null && !error ? (
                <SkeletonCard lines={8} />
            ) : (
                <section className="glass-panel rounded-2xl p-4" aria-label="Tahmin Ligi sıralaması">
                    <div className="mb-3 flex items-center gap-3">
                        <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                            <Trophy className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base font-bold text-white">Sıralama</h3>
                            <p className="text-xs text-slate-400">
                                {own ? `Sıran: ${own.rank}. · ${own.points} puan` : user ? 'Henüz puanlanan tahminin yok' : 'Sıranı görmek için giriş yap'}
                            </p>
                        </div>
                    </div>
                    {error ? (
                        <p className="text-xs text-rose-300">Tahmin Ligi yüklenemedi.</p>
                    ) : top.length === 0 ? (
                        <p className="text-xs text-slate-400">{emptyText}</p>
                    ) : (
                        <ol>
                            {top.map((entry) => <Row key={entry.uid} entry={entry} highlight={entry.uid === user?.uid} showBadges={isSeason} />)}
                            {ownOutsideTop && own && (
                                <>
                                    <li className="py-1 text-center text-xs text-slate-600" aria-hidden="true">⋯</li>
                                    <Row entry={own} highlight showBadges={isSeason} />
                                </>
                            )}
                        </ol>
                    )}
                </section>
            )}

            {(ownSeason || career) && <BadgePanel entry={ownSeason} career={career} />}
            {user && <PredictionHistory uid={user.uid} />}
        </div>
    );
};

export default PredictionLeague;
