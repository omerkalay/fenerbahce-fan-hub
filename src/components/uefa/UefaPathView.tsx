import type { UefaJourneyMatch, UefaPathStage, UefaPathStageStatus } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import TeamButton from '../clubs/TeamButton';
import UefaTeamCrest from '../UefaTeamCrest';
import { FENERBAHCE_ESPN_ID, parseUefaDate, shootoutScore } from '../../utils/uefaTies';
import ClockNote from '../ClockNote';
import EmptyState from './EmptyState';

const STATUS_LABELS: Record<UefaPathStageStatus, string> = {
    completed: 'Tur geçildi',
    active: 'Devam ediyor',
    upcoming: 'Sıradaki aşama',
    awaiting: 'Fikstür bekleniyor',
    bypassed: 'Doğrudan geçti',
    transferred: 'Alt kulvara geçti',
    eliminated: 'Elendi',
    locked: 'Henüz belli değil',
};

const RESULT_TONES = { win: 'text-emerald-400', draw: 'text-slate-300', loss: 'text-red-400' } as const;

const formatPart = (date: string | null, options: Intl.DateTimeFormatOptions): string | null => {
    const parsed = parseUefaDate(date);
    return parsed && new Intl.DateTimeFormat('tr-TR', { ...options }).format(parsed);
};

const getResultTone = (match: UefaJourneyMatch, isHome: boolean): string => {
    const own = Number((isHome ? match.homeTeam : match.awayTeam).score);
    const other = Number((isHome ? match.awayTeam : match.homeTeam).score);
    if (own === other) return RESULT_TONES.draw;
    return own > other ? RESULT_TONES.win : RESULT_TONES.loss;
};

const MatchLine = ({ match }: { match: UefaJourneyMatch }) => {
    const isHome = String(match.homeTeam.id) === FENERBAHCE_ESPN_ID;
    const opponent = isHome ? match.awayTeam : match.homeTeam;
    const isLive = match.status.state === 'in';
    const hasScore = (match.status.completed || isLive) && match.homeTeam.score != null && match.awayTeam.score != null;
    const kickoff = hasScore ? null : formatPart(match.date, { hour: '2-digit', minute: '2-digit' });

    return (
        <li className="border-t border-[var(--app-border)]">
            <TeamButton teamId={opponent.id} className="flex min-h-[3.25rem] w-full items-center gap-3 py-2 text-left">
                <span className="w-12 shrink-0 text-xs text-slate-400">
                    {formatPart(match.date, { day: 'numeric', month: 'short' }) ?? '–'}
                </span>
                <UefaTeamCrest team={opponent} className="h-6 w-6" />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-white">{localizeTeamName(opponent.name)}</p>
                    <p className="text-xs text-slate-400">{[isHome ? 'İç saha' : 'Deplasman', kickoff].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="shrink-0 text-right">
                    {hasScore ? (
                        <p className={`text-[15px] font-bold tabular-nums ${isLive ? 'text-yellow-400' : getResultTone(match, isHome)}`}>
                            {match.homeTeam.score}-{match.awayTeam.score}
                        </p>
                    ) : (
                        <p className="text-[15px] font-bold text-slate-300">-</p>
                    )}
                    {isLive && <p className="text-xs text-yellow-400">Canlı</p>}
                </div>
            </TeamButton>
        </li>
    );
};

const getSummary = (stage: UefaPathStage): string | null => {
    if (stage.key === 'league-phase' && stage.position) {
        return `${stage.position}. sıra${stage.points != null ? `, ${stage.points} puan` : ''}`;
    }
    if (!stage.aggregate) return null;

    const own = stage.aggregate[FENERBAHCE_ESPN_ID];
    const opponentId = Object.keys(stage.aggregate).find((teamId) => teamId !== FENERBAHCE_ESPN_ID);
    if (own == null || !opponentId) return null;
    const penalties = shootoutScore(stage.matches, FENERBAHCE_ESPN_ID, opponentId);
    return `Toplam ${own}-${stage.aggregate[opponentId]}${penalties ? `, penaltılar ${penalties}` : ''}`;
};

/** Fenerbahçe's European season, newest round first. */
const UefaPathView = ({ stages }: { stages: UefaPathStage[] }) => {
    const reached = stages.filter((stage) => stage.status !== 'locked');
    const ahead = stages.filter((stage) => stage.status === 'locked');
    const isOut = stages.some((stage) => stage.status === 'eliminated');
    if (reached.length === 0) return <EmptyState text="Avrupa yolu henüz açıklanmadı." />;

    return (
        <div className="pb-2">
            {!isOut && ahead.length > 0 && (
                <p className="border-b border-[var(--app-border)] px-4 py-3 text-xs leading-5 text-slate-400">
                    Sırada: {ahead.map((stage) => stage.label).join(', ')}
                </p>
            )}
            {[...reached].reverse().map((stage) => {
                const summary = getSummary(stage);
                return (
                    <section
                        key={`${stage.competitionKey || 'uefa'}-${stage.key}`}
                        className="border-b border-[var(--app-border)] px-4 pb-1 pt-5 last:border-b-0"
                        aria-label={stage.label}
                    >
                        <div className="flex items-baseline justify-between gap-3">
                            <h3 className="text-base font-bold text-white">{stage.label}</h3>
                            <span className="shrink-0 text-[13px] font-semibold text-white">
                                {stage.key === 'league-phase' && stage.status === 'completed' ? 'Tamamlandı' : STATUS_LABELS[stage.status]}
                            </span>
                        </div>
                        <p className="mb-3 mt-0.5 flex items-baseline justify-between gap-3 text-[13px] text-slate-400">
                            <span className="min-w-0">{[stage.competitionName, summary].filter(Boolean).join(' · ')}</span>
                            {stage.matches.some((match) => match.status.state === 'pre') && <ClockNote />}
                        </p>
                        <ul>
                            {stage.matches.map((match) => <MatchLine key={match.id} match={match} />)}
                        </ul>
                    </section>
                );
            })}
        </div>
    );
};

export default UefaPathView;
