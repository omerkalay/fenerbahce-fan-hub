import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, ChevronDown, X } from 'lucide-react';
import ModalViewport from '../ModalViewport';
import PlayerComparison from './PlayerComparison';
import PlayerImage from '../PlayerImage';
import PlayerBadges from '../match-lineups/PlayerBadges';
import { PLAYER_SHEET_LAYER } from '../modalLayers';
import { usePlayerProfile } from '../../hooks/usePlayerProfile';
import { formatRating, ratingTone } from '../../utils/lineupContributions';
import { localizeTeamName } from '../../utils/localize';
import { PlayerAvailabilitySign } from '../PlayerAvailabilityMark';
import { isUnavailable } from '../../utils/playerAvailability';
import { formatMarketValue } from '../../utils/marketValue';
import { localizePlayerName } from '../../utils/playerDisplay';
import { describePosition } from '../../utils/playerPosition';
import { formatSeasonLabel } from '../../utils/seasons';
import type { PlayerSheetTarget } from '../../contexts/playerSheetContextDef';
import { summarizePlayingTime, type PlayerProfileMatch, type PlayingTime } from '../../utils/playerProfile';
import { buildPlayerStatTable, sumDetails, type PlayerStatTable } from '../../utils/playerStatTable';
import type { PlayerStat, PlayerStatusEntry } from '../../types';

const STATUS: Record<Exclude<PlayerStatusEntry['status'], 'fit'>, string> = {
    injured: 'Sakat',
    suspended: 'Cezalı',
    doubtful: 'Belirsiz',
    'card-risk': 'Kart sınırında'
};

const VISIBLE_MATCHES = 5;

const describeCompetition = (label: string, goals: number, assists: number) => (
    `${label} ${goals} gol, ${assists} asist`
);

const formatMinutes = ({ minutes, complete }: PlayingTime) => `${minutes.toLocaleString('tr-TR')}${complete ? '' : '+'} dk`;

const describePlayingTime = ({ matches, goals, assists }: PlayingTime) => [
    `${matches} maç`,
    goals > 0 ? `${goals} gol` : null,
    assists > 0 ? `${assists} asist` : null
].filter(Boolean).join(' · ');

const describeAppearance = (match: PlayerProfileMatch): string => {
    if (match.redCards > 0 && match.out != null) return `${match.out}. dakikada atıldı`;
    if (match.minutes == null) return match.started ? 'İlk 11 · süresi bilinmiyor' : `${match.in}. dakikada girdi · süresi bilinmiyor`;
    if (!match.started) return match.in != null ? `${match.in}. dakikada girdi` : 'Sonradan girdi';
    return match.out != null ? `İlk 11 · ${match.out}. dakikada çıktı` : 'İlk 11';
};

const formatDate = (date: number) => new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' });

const scoreTone = ({ score }: PlayerProfileMatch): string => {
    const difference = Number(score.fenerbahce) - Number(score.opponent);
    if (difference > 0) return 'text-emerald-400';
    return difference < 0 ? 'text-rose-400' : 'text-[var(--app-text-soft)]';
};

const Figure = ({ label, value, loading = false }: { label: string; value: string | number; loading?: boolean }) => (
    <div className="min-w-0 flex-1 text-center">
        <dd className="text-2xl font-black tabular-nums text-[var(--app-text)]">
            {loading ? <span className="mx-auto block h-8 w-8 animate-pulse rounded bg-[var(--app-wash-strong)]" /> : value}
        </dd>
        <dt className="mt-0.5 text-xs text-[var(--app-muted)]">{label}</dt>
    </div>
);

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--app-border)] py-3 text-[15px] last:border-0">
        <dt className="text-[var(--app-text-soft)]">{label}</dt>
        <dd className="shrink-0 font-bold text-[var(--app-text)]">{children}</dd>
    </div>
);

const StatTable = ({ columns, rows }: PlayerStatTable) => (
    <table className="mt-4 w-full border-t border-[var(--app-border)] text-[15px]">
        <thead>
            <tr className="text-xs text-[var(--app-muted)]">
                <td />
                {columns.map((column) => <th key={column} scope="col" className="w-[4.5rem] pb-1 pt-3 text-right font-medium">{column}</th>)}
            </tr>
        </thead>
        <tbody>
            {rows.map(({ label, values }) => (
                <tr key={label} className="border-b border-[var(--app-border)] last:border-0">
                    <th scope="row" className="py-2.5 text-left font-normal text-[var(--app-text-soft)]">{label}</th>
                    {values.map((value, index) => <td key={columns[index]} className="py-2.5 text-right font-bold tabular-nums text-[var(--app-text)]">{value}</td>)}
                </tr>
            ))}
        </tbody>
    </table>
);

const MatchRow = ({ match }: { match: PlayerProfileMatch }) => {
    const rating = formatRating(match.rating ?? undefined);
    const { fenerbahce, opponent } = match.score;
    return (
        <li className="flex items-center gap-3 border-b border-[var(--app-border)] py-2.5 last:border-0">
            <div className="min-w-0 flex-1">
                <p className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-[var(--app-text)]">
                    <span className="truncate">{localizeTeamName(match.opponentName)}</span>
                    <PlayerBadges contribution={{ goals: match.goals, assists: match.assists }} className="shrink-0" />
                    {match.yellowCards > 0 && match.redCards === 0 && <span role="img" aria-label="Sarı kart" className="h-3 w-2 shrink-0 rounded-[2px] bg-yellow-400" />}
                    {match.redCards > 0 && <span role="img" aria-label="Kırmızı kart" className="h-3 w-2 shrink-0 rounded-[2px] bg-red-500" />}
                </p>
                <p className="mt-0.5 truncate text-xs text-[var(--app-muted)]">{formatDate(match.date)} · {match.competition} · {describeAppearance(match)}</p>
            </div>
            <span className={`shrink-0 text-[15px] font-bold tabular-nums ${scoreTone(match)}`}>
                {match.fenerbahceIsHome ? `${fenerbahce}-${opponent}` : `${opponent}-${fenerbahce}`}
            </span>
            {rating
                ? <span className={`w-9 shrink-0 rounded py-0.5 text-center text-xs font-black ${ratingTone(match.rating!)}`} aria-label={`Puan ${rating}`}>{rating}</span>
                : <span className="w-9 shrink-0 text-center text-xs text-[var(--app-subtle)]" aria-label="Puan yok">-</span>}
        </li>
    );
};

const competitionLine = (stat: PlayerStat) => [
    describeCompetition('Süper Lig', stat.leagueGoals, stat.leagueAssists),
    describeCompetition('Avrupa', stat.europaGoals, stat.europaAssists)
].join(' · ');

interface PlayerSheetProps {
    target: PlayerSheetTarget;
    onClose: () => void;
}

/** A player's season at a glance, opened from the bottom over any screen. */
const PlayerSheet = ({ target, onClose }: PlayerSheetProps) => {
    const profile = usePlayerProfile(target);
    const { season, player, statsState, stat, seasonState, matches, rating, awards, cards, xiPicks, status, marketValue } = profile;
    const [showAll, setShowAll] = useState(false);
    const [comparing, setComparing] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const name = localizePlayerName(player?.name || target.name);
    const subtitle = [
        player?.number ? `${player.number} numara` : null,
        player ? describePosition(player) : null,
        player?.former ? 'Eski oyuncu' : null,
        formatSeasonLabel(season)
    ].filter(Boolean).join(' · ');
    const statusLabel = status && status.status !== 'fit' ? STATUS[status.status] : null;
    const detail = sumDetails(stat);
    const goalkeeper = player ? player.position === 'G' : (detail?.saves ?? 0) > 0;
    const statTable = buildPlayerStatTable(stat, matches, goalkeeper);
    const figures: Array<[string, number]> = goalkeeper && detail
        ? [['Kurtarış', detail.saves], ['Yediği gol', detail.conceded]]
        : [['Gol', stat?.goals ?? 0], ['Asist', stat?.assists ?? 0]];
    const playingTime = summarizePlayingTime(matches, stat);
    const [showMinutes, setShowMinutes] = useState(false);
    const visibleMatches = showAll ? matches : matches.slice(0, VISIBLE_MATCHES);

    useEffect(() => {
        const previouslyFocused = document.activeElement as HTMLElement | null;
        // A match dialog underneath may already hold the lock, so its value is put back.
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        sheetRef.current?.focus({ preventScroll: true });
        return () => {
            document.body.style.overflow = previousOverflow;
            previouslyFocused?.focus({ preventScroll: true });
        };
    }, []);

    const showComparison = (value: boolean) => {
        setComparing(value);
        // The tapped button leaves the screen, so the focus stays on the window.
        sheetRef.current?.focus({ preventScroll: true });
    };

    return (
        <ModalViewport
            className={`fixed inset-0 ${PLAYER_SHEET_LAYER} flex items-end justify-center bg-black/50 animate-fadeIn sm:items-center`}
            onClick={onClose}
        >
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="player-sheet-title"
                tabIndex={-1}
                className="flex !max-h-[88%] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-2xl outline-none animate-slideUp"
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                    // Dialogs underneath listen for Escape and trap Tab on the document.
                    event.stopPropagation();
                    if (event.key === 'Escape') onClose();
                    if (event.key !== 'Tab') return;
                    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button'));
                    const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
                    if (document.activeElement !== edge && document.activeElement !== event.currentTarget) return;
                    event.preventDefault();
                    (event.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus();
                }}
            >
                {comparing ? (
                    <PlayerComparison target={target} profile={profile} onBack={() => showComparison(false)} onClose={onClose} />
                ) : (
                    <>
                        <header className="flex shrink-0 items-center gap-4 py-4 pl-5 pr-3">
                            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full bg-slate-800">
                                <PlayerImage
                                    src={player?.photo}
                                    alt=""
                                    className="h-full w-full object-cover"
                                    fallback={<div className="flex h-full w-full items-center justify-center text-lg font-bold text-white">{player?.number || name.slice(0, 1)}</div>}
                                />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 id="player-sheet-title" className="text-xl font-bold leading-tight text-[var(--app-text)]">{name}</h2>
                                <p className="mt-1 text-[13px] text-[var(--app-muted)]">{subtitle}</p>
                                {statsState === 'ready' && (
                                    <button
                                        type="button"
                                        onClick={() => showComparison(true)}
                                        className="tap-area relative mt-2 inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--app-wash-strong)] px-3 text-[13px] font-semibold text-[var(--app-text)]"
                                    >
                                        <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--app-accent)]" aria-hidden="true" />
                                        Karşılaştır
                                    </button>
                                )}
                            </div>
                            <button type="button" onClick={onClose} aria-label="Oyuncu sayfasını kapat" className="flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-full text-[var(--app-muted)]">
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </header>

                        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
                            {status && statusLabel && (
                                <p className="mb-4 flex items-center gap-2.5 border-y border-[var(--app-border)] py-3 text-[15px] text-[var(--app-text-soft)]">
                                    {isUnavailable(status) && <PlayerAvailabilitySign entry={status} />}
                                    <span>
                                        <span className="font-bold text-[var(--app-text)]">{statusLabel}</span>
                                        {status.detail && ` · ${status.detail}`}
                                        {status.returnDate && status.status !== 'suspended' && ` · Tahmini dönüş: ${status.returnDate}`}
                                    </span>
                                </p>
                            )}

                            {statsState === 'error' ? (
                                <p className="py-3 text-center text-sm text-[var(--app-muted)]">Gol ve asist verileri yüklenemedi.</p>
                            ) : (
                                <>
                                    <dl className="flex py-1">
                                        <Figure label="Maç" value={stat?.appearances ?? 0} loading={statsState === 'loading'} />
                                        {figures.map(([label, value]) => <Figure key={label} label={label} value={value} loading={statsState === 'loading'} />)}
                                    </dl>
                                    {stat && stat.goals + stat.assists > 0 && matches.length === 0 && (
                                        <p className="mt-2 text-center text-xs text-[var(--app-muted)]">{competitionLine(stat)}</p>
                                    )}
                                    {statTable && <StatTable {...statTable} />}
                                </>
                            )}

                            {matches.length > 0 && (
                                <section className="mt-4 border-t border-[var(--app-border)]">
                                    <button
                                        type="button"
                                        onClick={() => setShowMinutes((value) => !value)}
                                        aria-expanded={showMinutes}
                                        className="flex min-h-11 w-full items-center justify-between gap-4 py-3 text-[15px] text-[var(--app-text-soft)]"
                                    >
                                        Dakikalar
                                        <span className="flex items-center gap-1.5 font-bold text-[var(--app-text)]">
                                            {formatMinutes(playingTime.total)}
                                            <ChevronDown className={`h-4 w-4 text-[var(--app-muted)] transition-transform ${showMinutes ? 'rotate-180' : ''}`} aria-hidden="true" />
                                        </span>
                                    </button>
                                    {showMinutes && (
                                        <ul className="pb-3">
                                            {playingTime.competitions.map(({ name: competition, ...time }) => {
                                                const quiet = competition === 'Hazırlık';
                                                return (
                                                    <li key={competition} className={`flex items-baseline gap-3 py-1.5 ${quiet ? 'text-xs text-[var(--app-subtle)]' : 'text-sm text-[var(--app-text-soft)]'}`}>
                                                        <span className="min-w-0 flex-1">
                                                            {competition}
                                                            <span className={`ml-2 text-xs ${quiet ? '' : 'text-[var(--app-muted)]'}`}>{describePlayingTime(time)}</span>
                                                        </span>
                                                        <span className={`shrink-0 tabular-nums ${quiet ? '' : 'font-semibold text-[var(--app-text)]'}`}>{formatMinutes(time)}</span>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </section>
                            )}

                            {seasonState === 'ready' && (
                                <dl className={`border-t border-[var(--app-border)] ${matches.length > 0 ? '' : 'mt-4'}`}>
                                    {marketValue != null && marketValue > 0 && <Row label="Piyasa değeri">{formatMarketValue(marketValue)}</Row>}
                                    {rating && <Row label="Puan ortalaması">{rating.value.toFixed(1)} <span className="text-xs font-medium text-[var(--app-muted)]">({rating.count} maç)</span></Row>}
                                    <Row label="Maçın Oyuncusu">{awards > 0 ? `${awards} kez` : 'Henüz yok'}</Row>
                                    {cards && (
                                        <Row label="Ligde kart">
                                            {[`${cards.yellows} sarı`, cards.reds > 0 ? `${cards.reds} kırmızı` : null].filter(Boolean).join(', ')}
                                        </Row>
                                    )}
                                    {xiPicks && <Row label="İlk 11 tahminlerinde">%{xiPicks.percent} <span className="text-xs font-medium text-[var(--app-muted)]">({xiPicks.picked}/{xiPicks.predictions})</span></Row>}
                                </dl>
                            )}

                            {matches.length > 0 && (
                                <section className="mt-4">
                                    <h3 className="text-sm font-bold text-[var(--app-text)]">Son maçları</h3>
                                    <ul className="mt-1">
                                        {visibleMatches.map((match) => <MatchRow key={match.id} match={match} />)}
                                    </ul>
                                    {matches.length > VISIBLE_MATCHES && (
                                        <button
                                            type="button"
                                            onClick={() => setShowAll((value) => !value)}
                                            aria-expanded={showAll}
                                            className="mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 text-sm font-semibold text-[var(--app-text-soft)]"
                                        >
                                            {showAll ? 'Daha az' : `Tüm maçları (${matches.length})`}
                                            <ChevronDown className={`h-4 w-4 transition-transform ${showAll ? 'rotate-180' : ''}`} aria-hidden="true" />
                                        </button>
                                    )}
                                </section>
                            )}

                            {goalkeeper && statTable && (
                                <p className="mt-4 text-xs leading-relaxed text-[var(--app-subtle)]">Kurtarış yüzdesi, kaleyi bulan şutların kaçını kurtardığıdır.</p>
                            )}
                            <p className="mt-4 text-xs leading-relaxed text-[var(--app-subtle)]">
                                Maç, gol ve asist sayıları Süper Lig ve Avrupa maçlarındandır. Toplam dakikaya Türkiye Kupası dahil, hazırlık maçları değildir.{rating && ' Puanlar SofaScore.'}{marketValue != null && marketValue > 0 && ' Piyasa değeri SofaScore tahminidir.'}
                            </p>
                        </div>
                    </>
                )}
            </div>
        </ModalViewport>
    );
};

export default PlayerSheet;
