import { useEffect, useState, type ReactNode } from 'react';
import { onValue, ref } from 'firebase/database';
import { Maximize2, ScanSearch } from 'lucide-react';
import { database } from '../firebase';
import BottomSheet from './BottomSheet';
import OpponentSquad from './OpponentSquad';
import PastMeetingList from './PastMeetingList';
import SquadValueComparison from './SquadValueComparison';
import SharedPlayerList from './SharedPlayerList';
import TeamLogo from './TeamLogo';
import { FENERBAHCE_CREST_URL } from '../theme/teamCrest';
import { readDeviceCopy, saveDeviceCopy } from '../utils/deviceCopy';
import { localizeTeamName } from '../utils/localize';
import { buildEspnTeamLogoUrl } from '../utils/uefaTeamCrest';
import type { FormResultCode, OpponentAnalysisData, OpponentFormGame, OpponentStanding } from '../types';

interface OpponentAnalysisProps {
    matchId: string | number | null;
    /** The card is for the build-up only and hides once the match starts. */
    kickoffMs: number | null;
    preview?: OpponentAnalysisData | null;
}

const RESULT_NAME: Record<FormResultCode, string> = { W: 'Galibiyet', D: 'Beraberlik', L: 'Mağlubiyet' };
const RESULT_CLASS: Record<FormResultCode, string> = {
    W: 'bg-emerald-400',
    D: 'bg-slate-400',
    L: 'bg-rose-400'
};

const COPY_NAME = 'opponentAnalysis';

const formatDate = (value: string | null) => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isFinite(date.getTime())
        ? date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: '2-digit' })
        : '';
};

const standingLine = (standing: OpponentStanding | null) => (
    standing?.rank ? `${standing.rank}. sıra${standing.points != null ? ` · ${standing.points} puan` : ''}` : null
);

const ResultDot = ({ result }: { result: FormResultCode }) => (
    <span className={`h-2 w-2 shrink-0 rounded-full ${RESULT_CLASS[result]}`}>
        <span className="sr-only">{RESULT_NAME[result]}</span>
    </span>
);

/** Older stored answers have no club id; an initial in place of the crest would read like a result letter. */
const OpponentCrest = ({ game, className }: { game: OpponentFormGame; className: string }) => {
    const logoUrl = buildEspnTeamLogoUrl(game.opponentId ?? '');
    return logoUrl ? <TeamLogo teamId={null} name={localizeTeamName(game.opponentName)} logoUrl={logoUrl} wrapperClassName={`shrink-0 ${className}`} /> : null;
};

const GameRow = ({ result, date, crest, score, children }: { result: FormResultCode; date: string | null; crest?: ReactNode; score?: string; children: ReactNode }) => (
    <li className="flex items-center gap-3 border-b border-[var(--app-border)] py-2.5 text-sm text-[var(--app-text-soft)] last:border-0">
        <ResultDot result={result} />
        {crest}
        <span className="min-w-0 flex-1 truncate">{children}</span>
        {score && <span className="shrink-0 font-bold tabular-nums text-[var(--app-text)]">{score}</span>}
        <span className="shrink-0 text-xs text-[var(--app-muted)]">{formatDate(date)}</span>
    </li>
);

const OpponentAnalysis = ({ matchId, kickoffMs, preview }: OpponentAnalysisProps) => {
    const [analysis, setAnalysis] = useState<OpponentAnalysisData | null>(
        () => (preview === undefined ? readDeviceCopy(COPY_NAME) : preview),
    );
    const [expanded, setExpanded] = useState(false);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        if (preview !== undefined) {
            setAnalysis(preview);
            return;
        }
        return onValue(ref(database, 'cache/opponentAnalysis'), (snapshot) => {
            const value = snapshot.val() as OpponentAnalysisData | null;
            setAnalysis(value);
            saveDeviceCopy(COPY_NAME, value);
        }, () => setAnalysis(null));
    }, [preview]);

    if (!analysis || matchId == null || String(analysis.matchId) !== String(matchId)) return null;
    if (kickoffMs && now >= kickoffMs) return null;

    const form = Array.isArray(analysis.form) ? analysis.form : [];
    const headToHead = Array.isArray(analysis.headToHead) ? analysis.headToHead : [];
    const pastMatches = Array.isArray(analysis.pastMeetings?.matches) ? analysis.pastMeetings.matches : [];
    const sharedPlayers = Array.isArray(analysis.sharedPlayers) ? analysis.sharedPlayers : [];
    const opponentName = localizeTeamName(analysis.opponent?.name || 'Rakip');
    const opponentStanding = standingLine(analysis.opponent?.standing ?? null);
    const fenerbahceStanding = standingLine(analysis.fenerbahceStanding);
    const h2hTally = headToHead.reduce((tally, game) => ({ ...tally, [game.fenerbahceResult]: tally[game.fenerbahceResult] + 1 }), { W: 0, D: 0, L: 0 });

    if (form.length === 0 && headToHead.length === 0 && pastMatches.length === 0 && !opponentStanding) return null;

    const canExpand = form.length > 0 || headToHead.length > 0 || pastMatches.length > 0;

    return (
        <section className="page-section" aria-label="Rakip analizi">
            <button
                type="button"
                onClick={() => setExpanded(true)}
                disabled={!canExpand}
                aria-label={`${opponentName} analizini büyüt`}
                className="block w-full rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400"
            >
                <span className="flex items-center gap-3">
                    <span className="rounded-full bg-white/10 p-2 text-yellow-400">
                        <ScanSearch className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-3">
                            <span role="heading" aria-level={3} className="text-base font-bold text-white">Rakip Analizi</span>
                            {form.length > 0 && (
                                <span className="flex shrink-0 items-center gap-1.5">
                                    <span className="sr-only">Son {form.length} maçı</span>
                                    {form.map((game, index) => <ResultDot key={`${game.date}-${index}`} result={game.result} />)}
                                </span>
                            )}
                        </span>
                        <span className="block truncate text-xs text-slate-400">
                            {[opponentName, opponentStanding].filter(Boolean).join(' · ')}
                        </span>
                    </span>
                    {canExpand && <Maximize2 className="h-[18px] w-[18px] shrink-0 self-start text-slate-400" aria-hidden="true" />}
                </span>
            </button>

            {expanded && (
                <BottomSheet title="Rakip Analizi" subtitle={opponentName} onClose={() => setExpanded(false)}>
                    <div className="space-y-6 px-5 pb-3 pt-1">
                        {(opponentStanding || fenerbahceStanding) && (
                            <div className="grid grid-cols-2 gap-4 text-[13px] text-[var(--app-muted)]">
                                {[
                                    { name: opponentName, logo: analysis.opponent?.logo, line: opponentStanding },
                                    { name: 'Fenerbahçe', logo: FENERBAHCE_CREST_URL, line: fenerbahceStanding }
                                ].map((team) => (
                                    <div key={team.name} className="flex min-w-0 items-center gap-2.5">
                                        <TeamLogo teamId={null} name={team.name} logoUrl={team.logo} wrapperClassName="h-8 w-8 shrink-0" />
                                        <div className="min-w-0">
                                            <p className="truncate">{team.name}</p>
                                            <p className="text-[15px] font-bold text-[var(--app-text)]">{team.line || '-'}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        <SquadValueComparison opponentId={analysis.opponent?.id} />
                        <OpponentSquad teamId={analysis.opponent?.id} lineup={analysis.lastLineup} scorers={analysis.topScorers} />
                        {form.length > 0 && (
                            <div>
                                <h3 className="text-[15px] font-bold text-[var(--app-text)]">Son {form.length} maçı</h3>
                                <ul className="mt-1">
                                    {[...form].reverse().map((game, index) => (
                                        <GameRow key={`${game.date}-${index}`} result={game.result} date={game.date} crest={<OpponentCrest game={game} className="h-6 w-6" />} score={`${game.teamScore ?? '-'}-${game.opponentScore ?? '-'}`}>
                                            {localizeTeamName(game.opponentName)}
                                            <span className="text-[13px] text-[var(--app-muted)]"> {game.isHome ? 'iç saha' : 'deplasman'}</span>
                                        </GameRow>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {analysis.pastMeetings && pastMatches.length > 0 && (
                            <PastMeetingList pastMeetings={analysis.pastMeetings} matches={pastMatches} />
                        )}
                        {pastMatches.length === 0 && headToHead.length > 0 && (
                            <div>
                                <h3 className="text-[15px] font-bold text-[var(--app-text)]">
                                    Aradaki son {headToHead.length} maç
                                    <span className="ml-1.5 text-[13px] font-medium text-[var(--app-muted)]">{h2hTally.W} galibiyet, {h2hTally.D} beraberlik, {h2hTally.L} mağlubiyet</span>
                                </h3>
                                <ul className="mt-1">
                                    {headToHead.map((game, index) => (
                                        <GameRow key={`${game.date}-${index}`} result={game.fenerbahceResult} date={game.date}>
                                            {localizeTeamName(game.homeName)} <span className="font-bold text-[var(--app-text)]">{game.homeScore}-{game.awayScore}</span> {localizeTeamName(game.awayName)}
                                        </GameRow>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {sharedPlayers.length > 0 && <SharedPlayerList players={sharedPlayers} opponentName={opponentName} />}
                    </div>
                </BottomSheet>
            )}
        </section>
    );
};

export default OpponentAnalysis;
