import { useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { Swords } from 'lucide-react';
import { database } from '../firebase';
import { localizeTeamName } from '../utils/localize';
import type { FormResultCode, OpponentAnalysisData, OpponentStanding } from '../types';

interface OpponentAnalysisProps {
    matchId: string | number | null;
    /** The card is for the build-up only and hides once the match starts. */
    kickoffMs: number | null;
    preview?: OpponentAnalysisData | null;
}

const RESULT_LABEL: Record<FormResultCode, string> = { W: 'G', D: 'B', L: 'M' };
const RESULT_NAME: Record<FormResultCode, string> = { W: 'Galibiyet', D: 'Beraberlik', L: 'Mağlubiyet' };
const RESULT_CLASS: Record<FormResultCode, string> = {
    W: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
    D: 'bg-slate-400/15 text-slate-200 border-slate-300/20',
    L: 'bg-rose-500/20 text-rose-300 border-rose-400/30'
};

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

const OpponentAnalysis = ({ matchId, kickoffMs, preview }: OpponentAnalysisProps) => {
    const [analysis, setAnalysis] = useState<OpponentAnalysisData | null>(preview ?? null);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        if (preview !== undefined) {
            setAnalysis(preview);
            return;
        }
        return onValue(ref(database, 'cache/opponentAnalysis'), (snapshot) => {
            setAnalysis(snapshot.val() as OpponentAnalysisData | null);
        }, () => setAnalysis(null));
    }, [preview]);

    if (!analysis || matchId == null || String(analysis.matchId) !== String(matchId)) return null;
    if (kickoffMs && now >= kickoffMs) return null;

    const form = Array.isArray(analysis.form) ? analysis.form : [];
    const headToHead = Array.isArray(analysis.headToHead) ? analysis.headToHead : [];
    const opponentName = localizeTeamName(analysis.opponent?.name || 'Rakip');
    const opponentStanding = standingLine(analysis.opponent?.standing ?? null);
    const fenerbahceStanding = standingLine(analysis.fenerbahceStanding);
    const h2hTally = headToHead.reduce((tally, game) => ({ ...tally, [game.fenerbahceResult]: tally[game.fenerbahceResult] + 1 }), { W: 0, D: 0, L: 0 });

    if (form.length === 0 && headToHead.length === 0 && !opponentStanding) return null;

    return (
        <section className="glass-panel mb-6 rounded-2xl p-4" aria-label="Rakip analizi">
            <div className="mb-3 flex items-center gap-3">
                <div className="rounded-full bg-yellow-400/10 p-2 text-yellow-400">
                    <Swords className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                    <h3 className="text-base font-bold text-white">Rakip Analizi</h3>
                    <p className="truncate text-xs text-slate-400">{opponentName}</p>
                </div>
            </div>

            {(opponentStanding || fenerbahceStanding) && (
                <div className="mb-3 grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg bg-white/5 px-2.5 py-2">
                        <p className="truncate text-slate-400">{opponentName}</p>
                        <p className="font-black text-white">{opponentStanding || '-'}</p>
                    </div>
                    <div className="rounded-lg bg-white/5 px-2.5 py-2">
                        <p className="text-slate-400">Fenerbahçe</p>
                        <p className="font-black text-white">{fenerbahceStanding || '-'}</p>
                    </div>
                </div>
            )}

            {form.length > 0 && (
                <div className="mb-3">
                    <p className="mb-1.5 text-xs font-bold text-slate-300">Son {form.length} maçı</p>
                    <ul className="flex gap-1.5" aria-label={`${opponentName} son maçlar`}>
                        {form.map((game, index) => (
                            <li
                                key={`${game.date}-${index}`}
                                title={`${RESULT_NAME[game.result]} · ${game.isHome ? 'vs' : '@'} ${localizeTeamName(game.opponentName)} ${game.teamScore ?? '-'}-${game.opponentScore ?? '-'}`}
                                className={`flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-black ${RESULT_CLASS[game.result]}`}
                            >
                                <span aria-hidden="true">{RESULT_LABEL[game.result]}</span>
                                <span className="sr-only">{RESULT_NAME[game.result]}, {localizeTeamName(game.opponentName)} {game.teamScore}-{game.opponentScore}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-1 truncate text-[10px] text-slate-500">
                        Son maç: {form[form.length - 1].isHome ? 'vs' : '@'} {localizeTeamName(form[form.length - 1].opponentName)} {form[form.length - 1].teamScore}-{form[form.length - 1].opponentScore}
                    </p>
                </div>
            )}

            {headToHead.length > 0 && (
                <div>
                    <p className="mb-1.5 text-xs font-bold text-slate-300">
                        Aradaki son {headToHead.length} maç
                        <span className="ml-1 font-medium text-slate-500">· FB {h2hTally.W}G {h2hTally.D}B {h2hTally.L}M</span>
                    </p>
                    <ul className="space-y-1">
                        {headToHead.map((game, index) => (
                            <li key={`${game.date}-${index}`} className="flex items-center gap-2 border-b border-white/5 py-1 text-[12px] last:border-b-0">
                                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[10px] font-black ${RESULT_CLASS[game.fenerbahceResult]}`} aria-label={RESULT_NAME[game.fenerbahceResult]}>
                                    {RESULT_LABEL[game.fenerbahceResult]}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-slate-200">
                                    {localizeTeamName(game.homeName)} <span className="font-black text-white">{game.homeScore}-{game.awayScore}</span> {localizeTeamName(game.awayName)}
                                </span>
                                <span className="shrink-0 text-[10px] text-slate-500">{formatDate(game.date)}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
};

export default OpponentAnalysis;
