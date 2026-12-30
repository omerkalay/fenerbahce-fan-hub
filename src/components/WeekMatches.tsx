import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTodaysMatches } from '../hooks/useLiveTable';
import { fetchLeagueFixtures } from '../services/api';
import { isFenerbahceTeamName } from '../theme/teamCrest';
import type { LeagueMatch, LeagueMatchTeam, LiveLeagueMatch } from '../types';
import { localizeTeamName } from '../utils/localize';
import { buildEspnTeamLogoUrl } from '../utils/uefaTeamCrest';
import { findCurrentWeek, listMatchWeeks } from '../utils/weekMatches';
import ClockNote from './ClockNote';
import TeamButton from './clubs/TeamButton';
import TeamLogo from './TeamLogo';

const dayFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' });
const headingFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
const timeFormat = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });
const NO_DAY = 'Günü ve saati belli değil';

const formatRange = (matches: LeagueMatch[]): string => {
    const first = dayFormat.format(new Date(matches[0].date));
    const last = dayFormat.format(new Date(matches[matches.length - 1].date));
    // ESPN parks a week on one placeholder day until the league announces its kickoffs.
    if (matches.some((match) => !match.timeValid)) return `${first} haftası`;
    if (first === last) return first;
    const [firstDay, firstMonth] = first.split(' ');
    return last.endsWith(firstMonth) ? `${firstDay}-${last}` : `${first} - ${last}`;
};

const groupByDay = (matches: LeagueMatch[]): Array<[string, LeagueMatch[]]> => {
    const days = new Map<string, LeagueMatch[]>();
    for (const match of matches) {
        const day = match.timeValid || match.completed ? headingFormat.format(new Date(match.date)) : NO_DAY;
        days.set(day, [...(days.get(day) ?? []), match]);
    }
    return [...days];
};

const Team = ({ team, right = false }: { team: LeagueMatchTeam; right?: boolean }) => (
    <TeamButton teamId={team.id} className={`flex min-w-0 items-center gap-2 max-[359px]:gap-1 ${right ? '' : 'flex-row-reverse'}`}>
        <TeamLogo teamId={null} name={team.name} logoUrl={buildEspnTeamLogoUrl(team.id)} wrapperClassName="h-6 w-6 shrink-0 max-[359px]:h-5 max-[359px]:w-5" />
        <span className={`truncate text-sm font-semibold max-[359px]:text-xs ${isFenerbahceTeamName(team.name) ? 'text-yellow-400' : 'text-white'}`}>
            {localizeTeamName(team.shortName)}
        </span>
    </TeamButton>
);

const MatchRow = ({ match, live }: { match: LeagueMatch; live?: LiveLeagueMatch }) => {
    const shown = live && live.state !== 'pre' ? live : match;
    const hasScore = shown.homeGoals !== null && shown.awayGoals !== null;
    const isOwn = isFenerbahceTeamName(match.home.name) || isFenerbahceTeamName(match.away.name);
    const tone = isOwn ? 'text-yellow-400' : hasScore ? 'text-white' : 'text-slate-300';
    return (
        <li className="grid grid-cols-[minmax(0,1fr)_3.75rem_minmax(0,1fr)] items-center gap-x-1 border-b max-[359px]:grid-cols-[minmax(0,1fr)_3rem_minmax(0,1fr)] border-white/5 py-2.5">
            <Team team={match.home} />
            <span className={`text-center text-sm tabular-nums ${tone}`}>
                {hasScore
                    ? <b>{shown.homeGoals} - {shown.awayGoals}</b>
                    : match.postponed ? <span className="text-xs text-slate-400">Ertelendi</span>
                        : match.timeValid ? timeFormat.format(new Date(match.date)) : '-'}
                {live?.state === 'live' && <span className="block text-xs text-yellow-400">{live.clock}</span>}
            </span>
            <Team team={match.away} right />
        </li>
    );
};

const Notice = ({ text }: { text: string }) => <p className="px-5 py-12 text-center text-sm text-slate-400">{text}</p>;

const ARROW = 'flex h-11 w-11 items-center justify-center text-slate-300 disabled:opacity-30';

/** Every Süper Lig match of one week, opening with the week that is on or comes next. */
const WeekMatches = ({ seasonStartYear }: { seasonStartYear: number }) => {
    const [matches, setMatches] = useState<LeagueMatch[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [picked, setPicked] = useState<number | null>(null);
    const today = useTodaysMatches('tur.1', true);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        fetchLeagueFixtures(seasonStartYear).then((season) => {
            if (cancelled) return;
            setMatches(season);
            setLoading(false);
        });
        return () => { cancelled = true; };
    }, [seasonStartYear]);

    const weeks = useMemo(() => listMatchWeeks(matches ?? []), [matches]);

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center" role="status" aria-label="Yükleniyor">
                <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-yellow-400" />
            </div>
        );
    }
    if (weeks.length === 0) return <Notice text="Maç listesi şu anda yüklenemedi. Biraz sonra tekrar deneyebilirsin." />;

    const index = Math.min(picked ?? findCurrentWeek(weeks), weeks.length - 1);
    const week = weeks[index];
    const range = formatRange(week.matches);

    return (
        <div className="pb-4">
            <div className="sticky top-0 z-10 flex min-h-14 items-center justify-between border-b border-white/10 bg-[var(--standings-dialog-bg)] px-2 py-1">
                <button type="button" className={ARROW} disabled={index === 0} onClick={() => setPicked(index - 1)} aria-label="Önceki hafta">
                    <ChevronLeft className="h-5 w-5" />
                </button>
                <div className="min-w-0 text-center" aria-live="polite">
                    <p className="text-sm font-bold text-white">{week.number ? `${week.number}. hafta` : range}</p>
                    {week.number && <p className="text-xs text-slate-400">{range}</p>}
                </div>
                <button type="button" className={ARROW} disabled={index === weeks.length - 1} onClick={() => setPicked(index + 1)} aria-label="Sonraki hafta">
                    <ChevronRight className="h-5 w-5" />
                </button>
            </div>
            {groupByDay(week.matches).map(([day, list], order) => (
                <section key={day} className="px-4" aria-label={day}>
                    <h3 className="flex justify-between gap-3 pb-1 pt-4 text-xs font-semibold text-slate-400">
                        {day}{order === 0 && <ClockNote />}
                    </h3>
                    <ul>
                        {list.map((match) => <MatchRow key={match.id} match={match} live={today.find((item) => item.id === match.id)} />)}
                    </ul>
                </section>
            ))}
        </div>
    );
};

export default WeekMatches;
