import type { ReactNode } from 'react';
import BottomSheet from './BottomSheet';
import TeamCrest from './TeamCrest';
import ClockNote from './ClockNote';
import { SquadHeadValue } from './HeadValue';
import AllMeetingsRow from './clubs/AllMeetingsRow';
import ClubSquadSection from './clubs/ClubSquadSection';
import TeamButton from './clubs/TeamButton';
import { useClubCards } from '../contexts/clubCardsContextDef';
import { useTeamProfile } from '../hooks/useTeamProfile';
import { isFenerbahceTeamName } from '../theme/teamCrest';
import { shortTeamName } from '../utils/localize';
import { getCurrentSeasonStartYear } from '../utils/seasons';
import { describeTeam, getGoalMargin, type TeamRecord } from '../utils/teamProfile';
import type { ClubTable, LeagueMatch, StandingsRow } from '../types';

const dayFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
const hourFormat = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });

const formatRecord = ({ wins, draws, losses }: TeamRecord) => `${wins}G ${draws}B ${losses}M`;

const scoreTone = (margin: number): string => {
    if (margin > 0) return 'text-emerald-400';
    return margin < 0 ? 'text-rose-400' : 'text-[var(--app-text-soft)]';
};

const Figure = ({ label, value }: { label: string; value: number }) => (
    <div className="min-w-0 flex-1 text-center">
        <dd className="text-2xl font-bold tabular-nums text-[var(--app-text)]">{value}</dd>
        <dt className="mt-0.5 text-xs text-[var(--app-muted)]">{label}</dt>
    </div>
);

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--app-border)] py-3 text-sm last:border-0">
        <dt className="text-[var(--app-text-soft)]">{label}</dt>
        <dd className="shrink-0 font-bold tabular-nums text-[var(--app-text)]">{children}</dd>
    </div>
);

const Kickoff = ({ match }: { match: LeagueMatch }) => {
    const date = new Date(match.date);
    if (match.postponed) return <span className="shrink-0 text-xs text-[var(--app-muted)]">Ertelendi</span>;
    // ESPN parks a week on one placeholder day until the league announces its kickoffs.
    if (!match.timeValid) return <span className="shrink-0 text-xs text-[var(--app-muted)]">{dayFormat.format(date)} haftası</span>;
    return (
        <span className="shrink-0 text-sm tabular-nums text-[var(--app-text-soft)]">
            {dayFormat.format(date)} <span className="ml-1 font-bold text-[var(--app-text)]">{hourFormat.format(date)}</span>
        </span>
    );
};

interface MatchListProps {
    title: string;
    matches: LeagueMatch[];
    teamId: string;
    rows: StandingsRow[];
    /** The running match's minute. */
    clock?: string | null;
}

const MatchList = ({ title, matches, teamId, rows, clock }: MatchListProps) => {
    if (matches.length === 0) return null;
    const hasKickoff = matches.some((match) => match.timeValid && !match.postponed && getGoalMargin(match, teamId) === null);
    return (
        <section className="mt-5">
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-[var(--app-text)]">{title}</h3>
                {hasKickoff && <ClockNote />}
            </div>
            <ul className="mt-1">
                {matches.map((match) => {
                    const isHome = match.home.id === teamId;
                    const opponent = isHome ? match.away : match.home;
                    const team = rows.find((row) => row.team.id === opponent.id)?.team ?? { ...opponent, logo: '' };
                    const margin = getGoalMargin(match, teamId);
                    const detail = clock ?? (margin === null ? null : dayFormat.format(new Date(match.date)));
                    return (
                        <li key={match.id} className="border-b border-[var(--app-border)] last:border-0">
                            <TeamButton teamId={opponent.id} className="flex w-full items-center gap-3 py-2.5 text-left">
                                <TeamCrest team={team} className="h-7 w-7" />
                                <span className="min-w-0 flex-1">
                                    <span className={`block truncate text-sm font-semibold ${isFenerbahceTeamName(opponent.name) ? 'text-yellow-400' : 'text-[var(--app-text)]'}`}>
                                        {shortTeamName(opponent.name)}
                                    </span>
                                    <span className="block text-xs text-[var(--app-muted)]">
                                        {[isHome ? 'İç saha' : 'Deplasman', detail].filter(Boolean).join(' · ')}
                                    </span>
                                </span>
                                {margin === null
                                    ? <Kickoff match={match} />
                                    : <span className={`shrink-0 text-sm font-bold tabular-nums ${scoreTone(margin)}`}>{match.homeGoals}-{match.awayGoals}</span>}
                            </TeamButton>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

interface TeamProfileProps extends ClubTable {
    seasonStartYear: number;
}

export const TeamProfile = ({ row, rows, leagueSlug, seasonStartYear }: TeamProfileProps) => {
    const teamId = row.team.id;
    const { profile, failed } = useTeamProfile(leagueSlug, seasonStartYear, teamId);
    const hasCards = useClubCards() !== null;
    const list = { teamId, rows };

    return (
        <div className="px-5 pb-3">
            <dl className="flex py-2">
                <Figure label="Galibiyet" value={row.wins} />
                <Figure label="Beraberlik" value={row.draws} />
                <Figure label="Mağlubiyet" value={row.losses} />
            </dl>

            {hasCards && seasonStartYear === getCurrentSeasonStartYear() && <ClubSquadSection team={row.team} leagueSlug={leagueSlug} />}

            {profile && (
                <>
                    <MatchList title="Şu anki maçı" matches={profile.current ? [profile.current] : []} clock={profile.current?.clock} {...list} />
                    <MatchList title="Son 5 maç" matches={profile.recent} {...list} />
                    <MatchList title="Fenerbahçe ile bu sezon" matches={profile.fenerbahce} {...list} />
                    <AllMeetingsRow teamId={teamId} />
                    <MatchList title="Sıradaki maçları" matches={profile.next} {...list} />
                </>
            )}
            {!profile && !failed && <div className="mt-5 h-72 animate-pulse rounded-xl bg-[var(--app-wash)]" role="status" aria-label="Maçlar yükleniyor" />}
            {failed && <p className="py-6 text-center text-sm text-[var(--app-muted)]">Maçlar şu anda yüklenemedi.</p>}

            <dl className="mt-4 border-t border-[var(--app-border)]">
                <Row label="Attığı gol">{row.goalsFor}</Row>
                <Row label="Yediği gol">{row.goalsAgainst}</Row>
                {profile && (
                    <>
                        <Row label="İç sahada">{formatRecord(profile.home)}</Row>
                        <Row label="Deplasmanda">{formatRecord(profile.away)}</Row>
                    </>
                )}
            </dl>
        </div>
    );
};

/** A team's season in one league, opened from its row in the table. */
const TeamProfileSheet = ({ onClose, ...props }: TeamProfileProps & { onClose: () => void }) => (
    <BottomSheet
        {...describeTeam(props)}
        note={props.seasonStartYear === getCurrentSeasonStartYear() && <SquadHeadValue teamId={props.row.team.id} />}
        icon={<TeamCrest team={props.row.team} className="h-14 w-14" />}
        onClose={onClose}
    >
        <TeamProfile {...props} />
    </BottomSheet>
);

export default TeamProfileSheet;
