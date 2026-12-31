import { useEffect, useState, type ReactNode } from 'react';
import { onValue, ref } from 'firebase/database';
import { Maximize2, ScanSearch } from 'lucide-react';
import { database } from '../firebase';
import BottomSheet from './BottomSheet';
import MatchChances from './MatchChances';
import OpponentLeaguePlaces from './OpponentLeaguePlaces';
import OpponentSquad from './OpponentSquad';
import AllMeetingsRow from './clubs/AllMeetingsRow';
import PastMeetingList from './PastMeetingList';
import SquadValueComparison from './SquadValueComparison';
import SharedPlayerList from './SharedPlayerList';
import TeamButton from './clubs/TeamButton';
import TeamLogo from './TeamLogo';
import { readDeviceCopy, saveDeviceCopy } from '../utils/deviceCopy';
import { localizeTeamName } from '../utils/localize';
import { buildEspnTeamLogoUrl } from '../utils/uefaTeamCrest';
import type { MatchVenue } from '../utils/matchChances';
import type { FormResultCode, OpponentAnalysisData, OpponentFormGame, OpponentStanding } from '../types';

interface OpponentAnalysisProps {
    matchId: string | number | null;
    /** The card is for the build-up only and hides once the match starts. */
    kickoffMs: number | null;
    venue?: MatchVenue;
    isKnockout?: boolean;
    preview?: OpponentAnalysisData | null;
}

const RESULT_NAME: Record<FormResultCode, string> = { W: 'Galibiyet', D: 'Beraberlik', L: 'Mağlubiyet' };
const RESULT_CLASS: Record<FormResultCode, string> = {
    W: 'bg-emerald-400',
    D: 'bg-slate-400',
    L: 'bg-rose-400'
};
const SCORE_CLASS: Record<FormResultCode, string> = {
    W: 'text-emerald-400',
    D: 'text-[var(--app-text-soft)]',
    L: 'text-rose-400'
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

/** Same row as in the club card: opponent, place and day under it, home side's goals first. */
const FormRow = ({ game }: { game: OpponentFormGame }) => (
    <li className="border-b border-[var(--app-border)] last:border-0">
        <TeamButton teamId={game.opponentId} className="flex w-full items-center gap-3 py-2.5 text-left">
            <OpponentCrest game={game} className="h-7 w-7" />
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-[var(--app-text)]">{localizeTeamName(game.opponentName)}</span>
                <span className="block text-xs text-[var(--app-muted)]">
                    {[game.isHome ? 'İç saha' : 'Deplasman', formatDate(game.date)].filter(Boolean).join(' · ')}
                </span>
            </span>
            <span className={`shrink-0 text-sm font-bold tabular-nums ${SCORE_CLASS[game.result]}`}>
                {(game.isHome ? [game.teamScore, game.opponentScore] : [game.opponentScore, game.teamScore]).map((goals) => goals ?? '-').join('-')}
                <span className="sr-only"> {RESULT_NAME[game.result]}</span>
            </span>
        </TeamButton>
    </li>
);

const MeetingLine = ({ result, date, children }: { result: FormResultCode; date: string | null; children: ReactNode }) => (
    <li className="flex items-center gap-3 border-b border-[var(--app-border)] py-2.5 text-sm text-[var(--app-text)] last:border-0">
        <ResultDot result={result} />
        <span className="min-w-0 flex-1 truncate">{children}</span>
        <span className="shrink-0 text-xs text-[var(--app-muted)]">{formatDate(date)}</span>
    </li>
);

const OpponentAnalysis = ({ matchId, kickoffMs, venue = 'neutral', isKnockout = false, preview }: OpponentAnalysisProps) => {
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
                <BottomSheet title="Rakip Analizi" subtitle={[opponentName, opponentStanding].filter(Boolean).join(' · ')} onClose={() => setExpanded(false)}>
                    <div className="space-y-6 px-5 pb-3 pt-1">
                        <MatchChances league={analysis.league} opponentId={analysis.opponent?.id} opponentName={opponentName} venue={venue} isKnockout={isKnockout} />
                        <SquadValueComparison opponentId={analysis.opponent?.id} opponentLogo={analysis.opponent?.logo} />
                        <OpponentLeaguePlaces opponentId={analysis.opponent?.id} opponentName={opponentName} />
                        <OpponentSquad teamId={analysis.opponent?.id} lineup={analysis.lastLineup} scorers={analysis.topScorers} />
                        {form.length > 0 && (
                            <div>
                                <h3 className="text-base font-bold text-[var(--app-text)]">Son {form.length} maçı</h3>
                                <ul className="mt-1">
                                    {[...form].reverse().map((game, index) => (
                                        <FormRow key={`${game.date}-${index}`} game={game} />
                                    ))}
                                </ul>
                            </div>
                        )}
                        {analysis.pastMeetings && pastMatches.length > 0 && (
                            <div>
                                <PastMeetingList pastMeetings={analysis.pastMeetings} matches={pastMatches} />
                                {pastMatches.length < analysis.pastMeetings.record.played && <AllMeetingsRow teamId={analysis.opponent?.id} />}
                            </div>
                        )}
                        {pastMatches.length === 0 && headToHead.length > 0 && (
                            <div>
                                <h3 className="text-base font-bold text-[var(--app-text)]">
                                    Aradaki son {headToHead.length} maç
                                    <span className="ml-1.5 text-xs font-normal text-[var(--app-muted)]">{h2hTally.W} galibiyet, {h2hTally.D} beraberlik, {h2hTally.L} mağlubiyet</span>
                                </h3>
                                <ul className="mt-1">
                                    {headToHead.map((game, index) => (
                                        <MeetingLine key={`${game.date}-${index}`} result={game.fenerbahceResult} date={game.date}>
                                            {localizeTeamName(game.homeName)} <span className="font-bold text-[var(--app-text)]">{game.homeScore}-{game.awayScore}</span> {localizeTeamName(game.awayName)}
                                        </MeetingLine>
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
