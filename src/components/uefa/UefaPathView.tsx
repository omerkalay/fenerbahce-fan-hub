import type { UefaJourneyMatch, UefaPathStage, UefaPathStageStatus } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import UefaTeamCrest from '../UefaTeamCrest';
import { FENERBAHCE_ESPN_ID, parseUefaDate, shootoutScore } from '../../utils/uefaTies';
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

const STATUS_TONES: Record<UefaPathStageStatus, string> = {
    completed: 'text-emerald-400',
    active: 'text-yellow-400',
    upcoming: 'text-slate-300',
    awaiting: 'text-slate-400',
    bypassed: 'text-emerald-400',
    transferred: 'text-orange-300',
    eliminated: 'text-red-400',
    locked: 'text-slate-500',
};

const RESULT_TONES = { win: 'text-emerald-400', draw: 'text-slate-300', loss: 'text-red-400' } as const;

const formatPart = (date: string | null, options: Intl.DateTimeFormatOptions): string | null => {
    const parsed = parseUefaDate(date);
    return parsed && new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', ...options }).format(parsed);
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

    return (
        <li className="flex min-h-[3.25rem] items-center gap-3 border-t border-[var(--app-border)] py-2">
            <span className="w-12 shrink-0 text-xs text-slate-400">
                {formatPart(match.date, { day: 'numeric', month: 'short' }) ?? '–'}
            </span>
            <UefaTeamCrest team={opponent} className="h-6 w-6" />
            <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-white">{localizeTeamName(opponent.name)}</p>
                <p className="text-xs text-slate-400">{isHome ? 'İç saha' : 'Deplasman'}</p>
            </div>
            <div className="shrink-0 text-right">
                {hasScore ? (
                    <p className={`text-[15px] font-bold tabular-nums ${isLive ? 'text-yellow-400' : getResultTone(match, isHome)}`}>
                        {match.homeTeam.score}-{match.awayTeam.score}
                    </p>
                ) : (
                    <p className="text-sm tabular-nums text-slate-300">
                        {formatPart(match.date, { hour: '2-digit', minute: '2-digit' }) ?? 'Saat bekleniyor'}
                    </p>
                )}
                {isLive && <p className="text-xs text-yellow-400">Canlı</p>}
            </div>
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
                            <span className={`shrink-0 text-[13px] font-semibold ${STATUS_TONES[stage.status]}`}>
                                {stage.key === 'league-phase' && stage.status === 'completed' ? 'Tamamlandı' : STATUS_LABELS[stage.status]}
                            </span>
                        </div>
                        <p className="mb-3 mt-0.5 text-[13px] text-slate-400">
                            {[stage.competitionName, summary].filter(Boolean).join(' · ')}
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
