import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTodaysMatches } from '../hooks/useLiveTable';
import { fetchLeagueFixtures } from '../services/api';
import type { LeagueMatch } from '../types';
import { findCurrentWeek, formatWeekRange, listMatchWeeks } from '../utils/weekMatches';
import ClockNote from './ClockNote';
import WeekMatchRow from './WeekMatchRow';

const headingFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
const NO_DAY = 'Günü ve saati belli değil';

const groupByDay = (matches: LeagueMatch[]): Array<[string, LeagueMatch[]]> => {
    const days = new Map<string, LeagueMatch[]>();
    for (const match of matches) {
        const day = match.timeValid || match.completed ? headingFormat.format(new Date(match.date)) : NO_DAY;
        days.set(day, [...(days.get(day) ?? []), match]);
    }
    return [...days];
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
    const range = formatWeekRange(week.matches);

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
                        {list.map((match) => (
                            <li key={match.id}><WeekMatchRow match={match} live={today.find((item) => item.id === match.id)} /></li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    );
};

export default WeekMatches;
