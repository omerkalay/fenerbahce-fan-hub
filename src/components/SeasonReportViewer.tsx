import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import { useFanProfile } from '../hooks/useFanProfile';
import { useHalfSeasonReport } from '../hooks/useHalfSeasonReport';
import { useSwipeDownToClose } from '../hooks/useSwipeDownToClose';
import { localizeTeamName } from '../utils/localize';
import { findByPlayerName } from '../utils/playerIdentity';
import { formatGoals, joinNames, type HalfSeasonReport, type NamedCount } from '../utils/seasonReport';
import type { FanProfile } from '../utils/fanProfile';
import type { Player } from '../types';
import ModalViewport from './ModalViewport';
import PlayerImage from './PlayerImage';
import SeasonReportIcon from './SeasonReportIcon';

const Lead = ({ children }: { children: ReactNode }) => <p className="text-[15px] font-semibold text-slate-300">{children}</p>;
const Big = ({ children }: { children: ReactNode }) => <p className="text-8xl font-extrabold leading-none tracking-tight text-yellow-400">{children}</p>;
const Names = ({ names }: { names: string[] }) => (
    <h2 className={`font-extrabold leading-tight text-white ${names.length > 1 ? 'text-2xl' : 'text-3xl'}`}>{joinNames(names)}</h2>
);
const Rows = ({ children }: { children: ReactNode }) => <dl className="mt-7 w-full empty:hidden">{children}</dl>;
const Row = ({ label, value }: { label: string; value: ReactNode }) => (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/10 py-3 text-[15px] last:border-0">
        <dt className="min-w-0 text-left text-slate-300">{label}</dt>
        <dd className="shrink-0 font-bold tabular-nums text-white">{value}</dd>
    </div>
);
const GoalRows = ({ groups }: { groups: NamedCount[] }) => groups.map((group) => (
    <Row key={group.count} label={joinNames(group.names, 3)} value={formatGoals(group)} />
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

const formatDay = (date: string) => new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' });

const listPages = (report: HalfSeasonReport, squad: Player[], fan: FanProfile | null): ReactNode[] => {
    const { biggestWin, mostStarts, played, scorers: [top, ...others] } = report;
    const pages: ReactNode[] = [(
        <>
            <Lead>Devre arasına kadar</Lead>
            <Big>{played}</Big>
            <h2 className="mt-1 text-2xl font-bold text-white">maç oynadık</h2>
            <Rows>
                <Row label="Galibiyet" value={report.wins} />
                <Row label="Beraberlik" value={report.draws} />
                <Row label="Mağlubiyet" value={report.losses} />
                <Row label="Attığımız gol" value={report.goalsFor} />
                <Row label="Yediğimiz gol" value={report.goalsAgainst} />
            </Rows>
            <p className="mt-3 text-xs text-slate-400">Süper Lig ve Avrupa maçları</p>
        </>
    )];
    if (top) pages.push(
        <>
            <Face names={top.names} squad={squad} />
            <Lead>{top.names.length > 1 ? 'En golcülerimiz' : 'En golcümüz'}</Lead>
            <Names names={top.names} />
            <div className="mt-4 flex items-end gap-3">
                <Big>{top.count}</Big>
                <span className="pb-2 text-2xl font-bold text-white">gol</span>
            </div>
            <Rows><GoalRows groups={others.slice(0, 2)} /></Rows>
        </>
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
            <Lead>{mostStarts.count === played ? 'Hiç yedek kalmadı' : 'En çok ilk 11’de oynayan'}</Lead>
            <Names names={mostStarts.names} />
            <div className="mt-4 flex items-end gap-3">
                <Big>{mostStarts.count}</Big>
                <span className="pb-2 text-left text-xl font-bold leading-tight text-white">
                    {mostStarts.count === played ? 'maçın hepsinde' : 'maçta'}<br />ilk 11
                </span>
            </div>
            <Rows>
                {mostStarts.goals > 0 && <Row label="Attığı gol" value={mostStarts.goals} />}
                <Row label="Gol yemediğimiz maç" value={report.cleanSheets} />
            </Rows>
        </>
    );
    if (fan && fan.played > 0) pages.push(
        <>
            <Lead>Bir de sen</Lead>
            <Big>{fan.known}</Big>
            <h2 className="mt-1 text-2xl font-bold text-white">maçın sonucunu bildin</h2>
            <Rows>
                <Row label="Yaptığın tahmin" value={fan.played} />
                <Row label="Tam bildiğin skor" value={fan.exact} />
                {fan.bestStreak >= 2 && <Row label="En uzun serin" value={`${fan.bestStreak} maç`} />}
                {fan.rank !== null && <Row label="Tahmin Ligi sıran" value={`${fan.rank}.`} />}
            </Rows>
        </>
    );
    return pages;
};

interface SeasonReportViewerProps {
    seasonStartYear: number;
    onClose: () => void;
}

const Viewer = ({ seasonStartYear, fan, onClose }: SeasonReportViewerProps & { fan: FanProfile | null }) => {
    const result = useHalfSeasonReport(seasonStartYear);
    const [index, setIndex] = useState(0);
    const viewerRef = useRef<HTMLDivElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const pages = result.state === 'ready' ? listPages(result.report, result.squad, fan) : [];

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
        <ModalViewport className="share-viewer-backdrop fixed inset-0 flex items-stretch justify-center z-[100] animate-fadeIn">
            <div ref={viewerRef} className="share-viewer is-report" role="dialog" aria-modal="true" aria-label="Devre Arası Karnesi">
                <div className="share-viewer-stage">
                    <div className="share-viewer-top">
                        {pages.length > 0 && (
                            <div className="share-viewer-steps" aria-hidden="true">
                                {pages.map((_, position) => <span key={position} className={position <= index ? 'is-done' : ''} />)}
                            </div>
                        )}
                        <div className="share-viewer-bar">
                            <SeasonReportIcon className="h-9 w-9 shrink-0" />
                            <span className="share-viewer-meta"><strong>Devre Arası Karnesi</strong></span>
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

const ViewerWithFan = ({ uid, ...props }: SeasonReportViewerProps & { uid: string }) => (
    <Viewer {...props} fan={useFanProfile(uid, props.seasonStartYear).profile} />
);

/** The half-season report, read like a story. Signed-in fans get a last page about their own predictions. */
const SeasonReportViewer = ({ uid, ...props }: SeasonReportViewerProps & { uid?: string }) => (
    uid ? <ViewerWithFan {...props} uid={uid} /> : <Viewer {...props} fan={null} />
);

export default SeasonReportViewer;
