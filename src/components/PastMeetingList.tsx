import { useShowMore } from '../hooks/useShowMore';
import { localizeTeamName } from '../utils/localize';
import { listScorerLines } from '../utils/matchScorers';
import type { FormResultCode, PastMeeting, PastMeetings } from '../types';
import ShowMoreButton from './ShowMoreButton';

interface PastMeetingListProps {
    pastMeetings: PastMeetings;
    matches: PastMeeting[];
}

const FENERBAHCE_ESPN_ID = '436';
const COLLAPSED_COUNT = 5;

const RESULT: Record<FormResultCode, { name: string; className: string }> = {
    W: { name: 'Galibiyet', className: 'text-emerald-400' },
    D: { name: 'Beraberlik', className: 'text-slate-400' },
    L: { name: 'Mağlubiyet', className: 'text-rose-400' }
};

const resultOf = (match: PastMeeting): FormResultCode => {
    if (match.fenerbahceScore === match.opponentScore) return 'D';
    return match.fenerbahceScore > match.opponentScore ? 'W' : 'L';
};

const competitionOf = ({ league, isFriendly }: PastMeeting) => {
    if (isFriendly) return 'Hazırlık maçı';
    if (league === 'turkiye-kupasi') return 'Türkiye Kupası';
    if (league === 'super-kupa') return 'Süper Kupa';
    if (league.startsWith('uefa.champions')) return 'Şampiyonlar Ligi';
    if (league.startsWith('uefa.europa.conf')) return 'Konferans Ligi';
    if (league.startsWith('uefa.europa')) return 'Avrupa Ligi';
    return 'Süper Lig';
};

const formatDate = (value: string) => (
    new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
);

const TeamSide = ({ match, teamId, name, align }: { match: PastMeeting; teamId: string; name: string; align: string }) => (
    <div className={`min-w-0 ${align}`}>
        <p className={`truncate text-sm ${teamId === FENERBAHCE_ESPN_ID ? 'font-bold text-[var(--app-text)]' : 'text-[var(--app-text-soft)]'}`}>{name}</p>
        {listScorerLines(match.goals ?? [], teamId, name).map((line) => (
            <p key={line.key} className="mt-0.5 break-words text-xs leading-snug text-[var(--app-muted)]">
                {line.name} <span className="tabular-nums">{line.minutes.join(', ')}</span>
            </p>
        ))}
    </div>
);

export const MeetingRow = ({ match }: { match: PastMeeting }) => {
    const result = RESULT[resultOf(match)];
    const fenerbahce = { teamId: FENERBAHCE_ESPN_ID, name: 'Fenerbahçe', score: match.fenerbahceScore, shootout: match.shootout?.fenerbahce };
    const opponent = { teamId: match.opponentId, name: localizeTeamName(match.opponentName), score: match.opponentScore, shootout: match.shootout?.opponent };
    const [home, away] = match.isHome ? [fenerbahce, opponent] : [opponent, fenerbahce];

    return (
        <li className="border-b border-[var(--app-border)] py-3 last:border-0">
            <p className="text-center text-xs text-[var(--app-muted)]">{formatDate(match.date)} · {competitionOf(match)}</p>
            <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3">
                <TeamSide match={match} teamId={home.teamId} name={home.name} align="text-right" />
                <div className="text-center">
                    <p className={`text-base font-extrabold leading-5 tabular-nums ${result.className}`}>
                        {home.score}-{away.score}
                        <span className="sr-only"> {result.name}</span>
                    </p>
                    {match.shootout && <p className="mt-0.5 text-xs tabular-nums text-[var(--app-muted)]">pen. {home.shootout}-{away.shootout}</p>}
                </div>
                <TeamSide match={match} teamId={away.teamId} name={away.name} align="text-left" />
            </div>
        </li>
    );
};

/** Earlier matches against the next opponent, with their scorers. */
const PastMeetingList = ({ pastMeetings, matches }: PastMeetingListProps) => {
    const showMore = useShowMore();
    const { record, sinceYear } = pastMeetings;
    const visible = showMore.expanded ? matches : matches.slice(0, COLLAPSED_COUNT);

    return (
        <div>
            <h3 className="text-[15px] font-bold text-[var(--app-text)]">Aradaki maçlar</h3>
            {record.played > 0 && (
                <p className="mt-0.5 text-[13px] text-[var(--app-muted)]">
                    Lig ve Avrupa, {sinceYear}’dan beri {record.played} maç: {record.won} galibiyet, {record.drawn} beraberlik, {record.lost} mağlubiyet
                </p>
            )}
            <ul className="mt-1">
                {visible.map((match) => <MeetingRow key={match.id} match={match} />)}
            </ul>
            {matches.length > COLLAPSED_COUNT && <ShowMoreButton {...showMore} className="w-full justify-center border-t border-[var(--app-border)]" />}
        </div>
    );
};

export default PastMeetingList;
