import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import { useFanProfile, type FanProfileState } from '../hooks/useFanProfile';
import { useRankGuesses } from '../hooks/useRankGuesses';
import { useSeasonReport, type SeasonReportState } from '../hooks/useSeasonReport';
import { useSwipeDownToClose } from '../hooks/useSwipeDownToClose';
import { localizeTeamName } from '../utils/localize';
import { findByPlayerName } from '../utils/playerIdentity';
import { formatMonthKey } from '../utils/predictions';
import { formatGoals, getReportTitle, joinNames, pointsPerMatch, type MonthResults, type NamedCount, type SeasonReportKind } from '../utils/seasonReport';
import { formatPoints } from '../utils/xiPredictions';
import type { RankRoundId } from '../utils/rankPredictions';
import type { Player } from '../types';
import ModalViewport from './ModalViewport';
import PlayerImage from './PlayerImage';
import SeasonReportIcon from './SeasonReportIcon';

const Lead = ({ children }: { children: ReactNode }) => <p className="text-[0.9375rem] font-semibold text-slate-300">{children}</p>;
const Big = ({ children }: { children: ReactNode }) => <p className="text-8xl font-extrabold leading-none tracking-tight text-yellow-400">{children}</p>;
const Names = ({ names }: { names: string[] }) => (
    <h2 className={`font-extrabold leading-tight text-white ${names.length > 1 ? 'text-2xl' : 'text-3xl'}`}>{joinNames(names)}</h2>
);
const Rows = ({ children }: { children: ReactNode }) => <dl className="mt-7 w-full empty:hidden">{children}</dl>;
const Row = ({ label, value }: { label: string; value: ReactNode }) => (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/10 py-3 text-[0.9375rem] last:border-0">
        <dt className="min-w-0 text-left text-slate-300">{label}</dt>
        <dd className="shrink-0 font-bold tabular-nums text-white">{value}</dd>
    </div>
);
const Note = ({ children }: { children: ReactNode }) => <p className="mt-3 text-xs text-slate-400">{children}</p>;
const CountRows = ({ groups, unit }: { groups: NamedCount[]; unit?: string }) => groups.map((group) => (
    <Row key={group.count} label={joinNames(group.names, 3)} value={formatGoals(group, unit)} />
));

/** One round photo; players who share the count are only named. */
const Face = ({ names, squad }: { names: string[]; squad: Player[] }) => {
    const photo = names.length === 1 ? findByPlayerName(squad, names[0])?.photo : undefined;
    if (!photo) return null;
    return (
        <div className="mb-4 h-32 w-32 overflow-hidden rounded-full border-[3px] border-yellow-400 bg-slate-800">
            <PlayerImage src={photo} alt="" className="h-full w-full object-cover" fallback={null} />
        </div>
    );
};

/** One player with a big count beneath, or everyone who shares it. */
const PlayerCount = ({ group, squad, lead, unit, note, children }: {
    group: NamedCount;
    squad: Player[];
    lead: string;
    unit: string;
    note?: string;
    children?: ReactNode;
}) => (
    <>
        <Face names={group.names} squad={squad} />
        <Lead>{lead}</Lead>
        <Names names={group.names} />
        <div className="mt-4 flex items-end gap-3">
            <Big>{group.count}</Big>
            <span className="pb-2 text-2xl font-bold text-white">{unit}</span>
        </div>
        <Rows>{children}</Rows>
        {note && <Note>{note}</Note>}
    </>
);

const formatMonth = (month: number) => new Date(2026, month, 1).toLocaleDateString('tr-TR', { month: 'long' });

/** Every month of the year by its points per match, the best one in yellow. */
const Months = ({ all, best }: { all: MonthResults[]; best: MonthResults }) => (
    <>
        <Lead>En iyi ayımız</Lead>
        <p className="mt-1 text-5xl font-extrabold leading-none tracking-tight text-yellow-400">{formatMonth(best.month)}</p>
        <h2 className="mt-3 text-xl font-bold text-white">{best.wins + best.draws + best.losses} maçta {best.wins} galibiyet</h2>
        <ul className="mt-7 w-full space-y-3">
            {all.map((results) => {
                const { month, wins, draws, losses } = results;
                const isBest = month === best.month;
                return (
                    <li key={month} className="grid grid-cols-[4.5rem_1fr_4.5rem] items-center gap-3 text-sm">
                        <span className={`text-left ${isBest ? 'font-bold text-yellow-400' : 'text-slate-300'}`}>{formatMonth(month)}</span>
                        <span aria-hidden="true" className={`block h-1.5 rounded-full ${isBest ? 'bg-yellow-400' : 'bg-slate-500'}`} style={{ width: `${pointsPerMatch(results) / 3 * 100}%` }} />
                        <span className="text-right text-xs tabular-nums text-slate-400">
                            <span aria-hidden="true">{wins}G {draws}B {losses}M</span>
                            <span className="sr-only">{wins} galibiyet, {draws} beraberlik, {losses} mağlubiyet</span>
                        </span>
                    </li>
                );
            })}
        </ul>
        <Note>Çubuk, maç başına puanı gösterir</Note>
    </>
);

interface Fan extends Pick<FanProfileState, 'profile' | 'bestMonth'> {
    rankGuesses: Array<{ round: RankRoundId; rank: number }>;
}

/** Players are counted in these matches everywhere on the site. */
const PLAYER_SCOPE = 'Süper Lig ve Avrupa maçları';

const formatDay = (date: string) => new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' });

const listPages = ({ report, squad, summary, awards }: Extract<SeasonReportState, { state: 'ready' }>, fan: Fan | null, year: number | null): ReactNode[] => {
    const { biggestWin, months, mostStarts, played, scorers: [top, ...others], assists: [topAssists, ...otherAssists] } = report;
    const pages: ReactNode[] = [];
    const league = summary?.league;
    // The season's own total also holds the cups, so the player pages say what they count.
    const note = summary ? PLAYER_SCOPE : undefined;
    const neverBenched = !summary && mostStarts?.count === played;
    if (league) pages.push(
        <>
            <Lead>Süper Lig’de</Lead>
            <Big>{league.rank}.</Big>
            <h2 className="mt-1 text-2xl font-bold text-white">{league.rank === 1 ? 'olduk, şampiyonuz' : 'olduk'}</h2>
            <Rows>
                <Row label="Puan" value={league.points} />
                <Row label="Galibiyet" value={league.wins} />
                <Row label="Beraberlik" value={league.draws} />
                <Row label="Mağlubiyet" value={league.losses} />
                <Row label="Attığımız gol" value={league.goalsFor} />
                <Row label="Yediğimiz gol" value={league.goalsAgainst} />
            </Rows>
        </>
    );
    pages.push(
        <>
            <Lead>{year ? `${year} yılında` : summary ? 'Sezon boyunca' : 'Devre arasına kadar'}</Lead>
            <Big>{summary?.played ?? played}</Big>
            <h2 className="mt-1 text-2xl font-bold text-white">maç oynadık</h2>
            <Rows>
                <Row label="Galibiyet" value={summary?.wins ?? report.wins} />
                <Row label="Beraberlik" value={summary?.draws ?? report.draws} />
                <Row label="Mağlubiyet" value={summary?.losses ?? report.losses} />
                {summary
                    ? summary.cups.map((cup) => <Row key={cup.name} label={cup.name} value={cup.stage} />)
                    : (
                        <>
                            <Row label="Attığımız gol" value={report.goalsFor} />
                            <Row label="Yediğimiz gol" value={report.goalsAgainst} />
                        </>
                    )}
            </Rows>
            <Note>{summary?.competitions ?? PLAYER_SCOPE}</Note>
        </>
    );
    if (months?.best) pages.push(<Months all={months.all} best={months.best} />);
    if (top) pages.push(
        <PlayerCount group={top} squad={squad} lead={top.names.length > 1 ? 'En golcülerimiz' : 'En golcümüz'} unit="gol" note={note}>
            <CountRows groups={others.slice(0, 2)} />
        </PlayerCount>
    );
    if (summary && topAssists) pages.push(
        <PlayerCount group={topAssists} squad={squad} lead="En çok asist yapan" unit="asist" note={note}>
            <CountRows groups={otherAssists.slice(0, 2)} unit="asist" />
        </PlayerCount>
    );
    if (biggestWin) pages.push(
        <>
            <Lead>En farklı galibiyet</Lead>
            <Big>{biggestWin.score}</Big>
            <h2 className="mt-3 text-2xl font-bold text-white">{localizeTeamName(biggestWin.opponentName)}</h2>
            <p className="text-sm text-slate-400">{formatDay(biggestWin.date)}, {biggestWin.competition}</p>
            <Rows>
                {biggestWin.scorers.flatMap(({ count, names }) => names.map((name) => (
                    <Row key={name} label={name} value={`${count} gol`} />
                )))}
            </Rows>
        </>
    );
    if (mostStarts) pages.push(
        <>
            <Face names={mostStarts.names} squad={squad} />
            <Lead>{neverBenched ? 'Hiç yedek kalmadı' : 'En çok ilk 11’de oynayan'}</Lead>
            <Names names={mostStarts.names} />
            <div className="mt-4 flex items-end gap-3">
                <Big>{mostStarts.count}</Big>
                <span className="pb-2 text-left text-xl font-bold leading-tight text-white">
                    {neverBenched ? 'maçın hepsinde' : 'maçta'}<br />ilk 11
                </span>
            </div>
            <Rows>
                {mostStarts.goals > 0 && <Row label="Attığı gol" value={mostStarts.goals} />}
                <Row label="Gol yemediğimiz maç" value={report.cleanSheets} />
            </Rows>
            {note && <Note>{note}</Note>}
        </>
    );
    if (awards[0]) pages.push(
        <PlayerCount group={awards[0]} squad={squad} lead="En çok Maçın Oyuncusu seçilen" unit="kez">
            <CountRows groups={awards.slice(1, 3)} unit="kez" />
        </PlayerCount>
    );
    const profile = fan?.profile;
    if (profile && profile.played > 0) pages.push(
        <>
            <Lead>Bir de sen</Lead>
            <Big>{profile.known}</Big>
            <h2 className="mt-1 text-2xl font-bold text-white">maçın sonucunu bildin</h2>
            <Rows>
                <Row label="Yaptığın tahmin" value={profile.played} />
                <Row label="Tam bildiğin skor" value={profile.exact} />
                {profile.bestStreak >= 2 && <Row label="En uzun serin" value={`${profile.bestStreak} maç`} />}
                {!summary && profile.rank !== null && <Row label="Tahmin Ligi sıran" value={`${profile.rank}.`} />}
            </Rows>
        </>
    );
    if (summary && fan && profile && profile.rank !== null) pages.push(
        <>
            <Lead>Tahmin Ligi’nde</Lead>
            <Big>{profile.rank}.</Big>
            <h2 className="mt-1 text-2xl font-bold text-white">sıradasın</h2>
            <Rows>
                <Row label="Puanın" value={formatPoints(profile.points)} />
                {fan.bestMonth && <Row label="En iyi ayın" value={`${formatMonthKey(fan.bestMonth.key)}, ${formatPoints(fan.bestMonth.points)} puan`} />}
                {profile.xiAverage !== null && (
                    <Row label="İlk 11 tahminin" value={`Ortalama ${profile.xiAverage.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} doğru`} />
                )}
                {fan.rankGuesses.map(({ round, rank }) => (
                    <Row key={round} label={round === 'summer' ? 'Eylül’deki lig tahminin' : 'Şubat’taki lig tahminin'} value={`${rank}. oluruz`} />
                ))}
            </Rows>
        </>
    );
    return pages;
};

interface SeasonReportViewerProps {
    kind: SeasonReportKind;
    seasonStartYear: number;
    onClose: () => void;
}

const Viewer = ({ kind, seasonStartYear, fan, onClose }: SeasonReportViewerProps & { fan: Fan | null }) => {
    const result = useSeasonReport(seasonStartYear, kind);
    const title = getReportTitle(kind, seasonStartYear);
    const [index, setIndex] = useState(0);
    const viewerRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const pages = result.state === 'ready' ? listPages(result, fan, kind === 'year' ? seasonStartYear : null) : [];

    useBodyScrollLock(true);
    useSwipeDownToClose(viewerRef, onClose);
    useEffect(() => closeRef.current?.focus(), []);

    const goTo = (step: number) => {
        if (index + step >= pages.length) onClose();
        else setIndex(Math.max(0, index + step));
    };

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
            if (pages.length === 0) return;
            if (event.key === 'ArrowRight') goTo(1);
            if (event.key === 'ArrowLeft') goTo(-1);
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    });

    return (
        <ModalViewport onClose={onClose} pullToClose={false} className="share-viewer-backdrop fixed inset-0 flex items-stretch justify-center z-[100] animate-fadeIn">
            <div ref={viewerRef} className="share-viewer is-report" role="dialog" aria-modal="true" aria-label={title}>
                <div className="share-viewer-stage">
                    <div className="share-viewer-top">
                        {pages.length > 0 && (
                            <div className="share-viewer-steps" aria-hidden="true">
                                {pages.map((_, position) => <span key={position} className={position <= index ? 'is-done' : ''} />)}
                            </div>
                        )}
                        <div className="share-viewer-bar">
                            <SeasonReportIcon year={kind === 'year' ? seasonStartYear : undefined} className="h-9 w-9 shrink-0" />
                            <span className="share-viewer-meta"><strong>{title}</strong></span>
                            <button ref={closeRef} type="button" className="share-viewer-icon" onClick={onClose} aria-label="Karneyi kapat">
                                <X className="h-[26px] w-[26px]" strokeWidth={2.2} aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                    <div className="share-viewer-content">
                        {result.state === 'loading' && <p role="status" className="text-sm text-slate-400">Yükleniyor...</p>}
                        {result.state === 'error' && <p role="alert" className="share-viewer-error">Karne şu an yüklenemedi. Biraz sonra tekrar dene.</p>}
                        {pages.length > 0 && (
                            <>
                                <div key={index} aria-live="polite" className="flex w-full flex-col items-center px-5 pb-6 text-center">{pages[index]}</div>
                                <button type="button" className="share-viewer-side is-left" onClick={() => goTo(-1)} disabled={index === 0} aria-label="Önceki sayfa" />
                                <button type="button" className="share-viewer-side is-right" onClick={() => goTo(1)} aria-label={index === pages.length - 1 ? 'Karneyi bitir' : 'Sonraki sayfa'} />
                            </>
                        )}
                    </div>
                </div>
            </div>
        </ModalViewport>
    );
};

const ViewerWithFan = ({ uid, ...props }: SeasonReportViewerProps & { uid: string }) => {
    const { profile, bestMonth } = useFanProfile(uid, props.seasonStartYear);
    const rankGuesses = useRankGuesses(uid, props.seasonStartYear, props.kind === 'full');
    return <Viewer {...props} fan={{ profile, bestMonth, rankGuesses }} />;
};

/** The season so far or the finished one, read like a story. Signed-in fans get their own predictions at the end. */
const SeasonReportViewer = ({ uid, ...props }: SeasonReportViewerProps & { uid?: string }) => (
    // A year holds the halves of two seasons, a fan's predictions are counted by season.
    uid && props.kind !== 'year' ? <ViewerWithFan {...props} uid={uid} /> : <Viewer {...props} fan={null} />
);

export default SeasonReportViewer;
