import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { fetchLeagueFixtures } from '../services/api';
import type { LeagueMatch, LiveLeagueMatch } from '../types';
import { findCurrentWeek, formatWeekRange, listMatchWeeks, pickNextMatches } from '../utils/weekMatches';
import ClockNote from './ClockNote';
import WeekMatchRow from './WeekMatchRow';

const VISIBLE_MATCHES = 3;
/** The season list is large, so it is only read when this part of Pano comes near the screen. */
const LOAD_AHEAD = '600px 0px';

interface HomeWeekMatchesProps {
    seasonStartYear: number;
    today: LiveLeagueMatch[];
    onOpen: () => void;
}

/** The next three Süper Lig matches on Pano; a tap opens the whole week. */
const HomeWeekMatches = ({ seasonStartYear, today, onOpen }: HomeWeekMatchesProps) => {
    const markerRef = useRef<HTMLDivElement>(null);
    const [near, setNear] = useState(false);
    const [matches, setMatches] = useState<LeagueMatch[]>([]);

    useEffect(() => {
        const marker = markerRef.current;
        if (!marker || near) return;
        if (typeof IntersectionObserver === 'undefined') {
            setNear(true);
            return;
        }
        const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) setNear(true);
        }, { rootMargin: LOAD_AHEAD });
        observer.observe(marker);
        return () => observer.disconnect();
    }, [near]);

    useEffect(() => {
        if (!near) return;
        let cancelled = false;
        fetchLeagueFixtures(seasonStartYear).then((season) => { if (!cancelled) setMatches(season ?? []); });
        return () => { cancelled = true; };
    }, [near, seasonStartYear]);

    // Today's list knows about a final whistle before the season list does.
    const weeks = useMemo(() => listMatchWeeks(matches.map((match) => {
        const now = today.find((item) => item.id === match.id);
        return now?.state === 'finished' ? now : match;
    })), [matches, today]);

    if (weeks.length === 0) return <div ref={markerRef} aria-hidden="true" />;
    const week = weeks[findCurrentWeek(weeks)];
    const range = formatWeekRange(week.matches);

    return (
        <section className="page-section" aria-label="Haftanın Maçları">
            <button
                type="button"
                onClick={onOpen}
                aria-haspopup="dialog"
                className="block w-full rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400"
            >
                <span className="flex items-center justify-between gap-3">
                    <span role="heading" aria-level={3} className="text-base font-bold text-white">Haftanın Maçları</span>
                    <Maximize2 className="h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden="true" />
                </span>
                <span className="mt-0.5 flex justify-between gap-3 text-xs text-slate-400">
                    {week.number ? `${week.number}. hafta, ${range}` : range}<ClockNote />
                </span>
                <span className="mt-1 block [&>*:last-child]:border-0">
                    {pickNextMatches(week.matches, VISIBLE_MATCHES).map((match) => (
                        <WeekMatchRow key={match.id} match={match} live={today.find((item) => item.id === match.id)} compact />
                    ))}
                </span>
            </button>
        </section>
    );
};

export default HomeWeekMatches;
