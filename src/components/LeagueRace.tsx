import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { fetchEspnStandings, fetchLeagueFixtures } from '../services/api';
import { readCachedStandings } from '../services/api/data-source';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { useTheme } from '../contexts/themeContextDef';
import { isFenerbahceTeamName, resolveTeamCrest } from '../theme/teamCrest';
import { clampGoals } from '../utils/predictions';
import { localizeTeamName } from '../utils/localize';
import {
    getPendingMatches,
    getTeamMatches,
    groupByWeek,
    pickRaceTeams,
    projectStandings,
    type ScoreEntries,
    type ScoreEntry
} from '../utils/leagueRace';
import type { LeagueMatch, LeagueMatchTeam, StandingsRow } from '../types';

const VISIBLE_WEEKS = 6;

interface LeagueRaceProps {
    view: 'fixtures' | 'whatIf';
    seasonStartYear: number;
    entries: ScoreEntries;
    onEntriesChange: (entries: ScoreEntries) => void;
}

interface RaceData {
    rows: StandingsRow[];
    matches: LeagueMatch[];
}

const dayFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' });
const matchFormat = new Intl.DateTimeFormat('tr-TR', {
    timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', weekday: 'short'
});

const formatWeek = (week: LeagueMatch[]): string => {
    if (week[0].postponed) return 'Ertelenen maçlar';
    const first = dayFormat.format(new Date(week[0].date));
    const last = dayFormat.format(new Date(week[week.length - 1].date));
    // ESPN parks a week on one placeholder day until the league announces its kickoffs.
    if (week.some((match) => !match.timeValid)) return `${first} haftası`;
    if (first === last) return first;
    const [firstDay, firstMonth] = first.split(' ');
    return last.endsWith(firstMonth) ? `${firstDay}-${last}` : `${first} - ${last}`;
};

const Crest = ({ team, logo, className }: { team: { name: string }; logo?: string; className: string }) => {
    const { theme } = useTheme();
    const src = resolveTeamCrest({ theme, defaultSrc: logo, teamName: team.name });
    return (
        <span className={`flex shrink-0 items-center justify-center ${className}`}>
            {src && (
                <img
                    src={src}
                    alt=""
                    className="h-full w-full object-contain"
                    onError={(event) => { event.currentTarget.style.display = 'none'; }}
                />
            )}
        </span>
    );
};

const Notice = ({ text }: { text: string }) => (
    <p className="px-5 py-12 text-center text-sm text-slate-400">{text}</p>
);

const RaceFixtures = ({ race, weeks, pending, logos }: {
    race: StandingsRow[];
    weeks: LeagueMatch[][];
    pending: LeagueMatch[];
    logos: Map<string, string>;
}) => {
    const [showAll, setShowAll] = useState(false);
    const raceIds = new Set(race.map((row) => row.team.id));
    // Fenerbahçe stays pinned on the left while the rivals scroll next to it.
    const columns = [
        ...race.filter((row) => isFenerbahceTeamName(row.team.name)),
        ...race.filter((row) => !isFenerbahceTeamName(row.team.name))
    ];
    const raceWeeks = weeks.filter((week) => week.some((match) => raceIds.has(match.home.id) || raceIds.has(match.away.id)));
    const visibleWeeks = showAll ? raceWeeks : raceWeeks.slice(0, VISIBLE_WEEKS);
    const pinned = (index: number) => (index === 0 ? 'sticky left-0 z-10 border-r border-white/10 bg-[var(--standings-dialog-bg)]' : '');

    return (
        <div>
            <p className="px-4 pb-1 pt-3 text-xs text-slate-400">
                Sarı kutular yarıştaki iki takımın birbiriyle maçı.
            </p>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Yarıştaki takımların kalan maçları">
                <table className="w-full border-separate border-spacing-0 text-center">
                    <thead>
                        <tr>
                            {columns.map((row, index) => (
                                <th key={row.team.id} scope="col" className={`min-w-[6.25rem] border-b border-white/10 px-1.5 py-3 align-top font-normal ${pinned(index)}`}>
                                    <Crest team={row.team} logo={row.team.logo} className="mx-auto h-8 w-8" />
                                    <span className={`mt-1.5 block truncate text-xs font-semibold ${index === 0 ? 'text-yellow-400' : 'text-white'}`}>
                                        {localizeTeamName(row.team.name)}
                                    </span>
                                    <span className="mt-0.5 block text-[11px] text-slate-400">{row.rank}. sıra, {row.points} puan</span>
                                    <span className="block text-[11px] text-slate-500">{getTeamMatches(pending, row.team.id).length} maç kaldı</span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    {visibleWeeks.map((week) => (
                        <tbody key={week[0].id}>
                            <tr>
                                <th colSpan={columns.length} scope="rowgroup" className="p-0 text-left font-medium">
                                    <span className="sticky left-0 inline-block px-4 pb-1 pt-3 text-[11px] text-slate-400">{formatWeek(week)}</span>
                                </th>
                            </tr>
                            <tr>
                                {columns.map((row, index) => (
                                    <td key={row.team.id} className={`px-1.5 pb-2 align-top ${pinned(index)}`}>
                                        {getTeamMatches(week, row.team.id).map((match) => {
                                            const isHome = match.home.id === row.team.id;
                                            const opponent = isHome ? match.away : match.home;
                                            const direct = raceIds.has(opponent.id);
                                            return (
                                                <div
                                                    key={match.id}
                                                    className={`mb-1 rounded-xl border px-1 py-2 ${direct ? 'border-yellow-400/40 bg-yellow-400/10' : 'border-transparent bg-white/5'}`}
                                                >
                                                    <Crest team={opponent} logo={logos.get(opponent.id)} className="mx-auto h-6 w-6" />
                                                    <span className={`mt-1 block truncate text-[11px] font-medium ${direct ? 'text-yellow-200' : 'text-slate-200'}`}>
                                                        {localizeTeamName(opponent.shortName)}
                                                    </span>
                                                    <span className="block text-[10px] text-slate-400">{isHome ? 'İç saha' : 'Deplasman'}</span>
                                                </div>
                                            );
                                        })}
                                    </td>
                                ))}
                            </tr>
                        </tbody>
                    ))}
                </table>
            </div>
            {raceWeeks.length > VISIBLE_WEEKS && (
                <button
                    type="button"
                    onClick={() => setShowAll((value) => !value)}
                    className="min-h-11 w-full border-t border-white/10 text-xs font-semibold text-yellow-400"
                >
                    {showAll ? 'İlk haftaları göster' : `Kalan ${raceWeeks.length} haftanın tamamını göster`}
                </button>
            )}
        </div>
    );
};

const GoalRow = ({ team, logo, goals, onStep }: {
    team: LeagueMatchTeam;
    logo?: string;
    goals: number | null;
    onStep: (step: 1 | -1) => void;
}) => {
    const name = localizeTeamName(team.name);
    const button = 'flex h-11 w-11 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-white/10 disabled:opacity-30';
    return (
        <div className="flex items-center gap-2.5">
            <Crest team={team} logo={logo} className="h-6 w-6" />
            <span className={`min-w-0 flex-1 truncate text-sm ${isFenerbahceTeamName(team.name) ? 'font-semibold text-yellow-300' : 'text-slate-200'}`}>{name}</span>
            <button type="button" className={button} disabled={goals === 0} onClick={() => onStep(-1)} aria-label={`${name} golünü azalt`}>
                <Minus className="h-4 w-4" />
            </button>
            <span className="w-5 text-center text-lg font-bold tabular-nums text-white" aria-live="polite">{goals ?? '-'}</span>
            <button type="button" className={button} onClick={() => onStep(1)} aria-label={`${name} golünü artır`}>
                <Plus className="h-4 w-4" />
            </button>
        </div>
    );
};

const WhatIf = ({ race, rows, matches, weeks, logos, entries, onEntriesChange }: {
    race: StandingsRow[];
    rows: StandingsRow[];
    matches: LeagueMatch[];
    weeks: LeagueMatch[][];
    logos: Map<string, string>;
    entries: ScoreEntries;
    onEntriesChange: (entries: ScoreEntries) => void;
}) => {
    const [weekIndex, setWeekIndex] = useState(0);
    const [showOthers, setShowOthers] = useState(false);
    const [showFullTable, setShowFullTable] = useState(false);
    const raceIds = new Set(race.map((row) => row.team.id));
    const projected = useMemo(() => projectStandings(rows, matches, entries), [entries, matches, rows]);
    // A team that climbs into the race through an entered score has to show up too.
    const visibleRows = showFullTable
        ? projected
        : projected.filter((row) => row.rank <= race.length || raceIds.has(row.team.id));
    const fener = projected.find((row) => isFenerbahceTeamName(row.team.name));
    const enteredCount = matches.filter((match) => !match.completed && entries[match.id]).length;
    const week = weeks[Math.min(weekIndex, weeks.length - 1)];
    const isRaceMatch = (match: LeagueMatch) => raceIds.has(match.home.id) || raceIds.has(match.away.id);
    const raceMatches = week.filter(isRaceMatch);
    const otherMatches = week.filter((match) => !isRaceMatch(match));
    const shownMatches = showOthers || raceMatches.length === 0 ? [...raceMatches, ...otherMatches] : raceMatches;

    const step = (match: LeagueMatch, side: keyof ScoreEntry, change: 1 | -1) => {
        const current = entries[match.id] ?? { home: 0, away: 0 };
        onEntriesChange({ ...entries, [match.id]: { ...current, [side]: clampGoals(current[side] + change) } });
    };
    const clear = (matchId: string) => {
        const next = { ...entries };
        delete next[matchId];
        onEntriesChange(next);
    };

    return (
        <div>
            <div className="border-b border-white/10 pb-1">
                <div className="flex min-h-11 items-center justify-between gap-3 px-4">
                    <p className="text-xs text-slate-400">
                        {enteredCount > 0 ? `${enteredCount} maçın skoru eklendi` : 'Aşağıdan skor gir, tablo değişsin.'}
                    </p>
                    {enteredCount > 0 && (
                        <button type="button" onClick={() => onEntriesChange({})} className="min-h-11 shrink-0 text-xs font-semibold text-yellow-400">
                            Hepsini sil
                        </button>
                    )}
                </div>
                <table className="w-full border-collapse text-left text-sm" aria-label="Tahmini puan durumu">
                    <thead>
                        <tr className="text-[11px] text-slate-500">
                            <th className="w-14 py-1 pl-4 font-medium">Sıra</th>
                            <th className="py-1 font-medium">Takım</th>
                            <th className="w-9 py-1 text-center font-medium">O</th>
                            <th className="w-11 py-1 text-center font-medium">AV</th>
                            <th className="w-20 py-1 pr-4 text-right font-medium">Puan</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visibleRows.map((row) => {
                            const isFener = isFenerbahceTeamName(row.team.name);
                            const move = row.previousRank - row.rank;
                            return (
                                <tr key={row.team.id} className={isFener ? 'bg-yellow-400/[0.08]' : ''}>
                                    <td className="py-1.5 pl-4 tabular-nums">
                                        <span className={`font-bold ${isFener ? 'text-yellow-400' : 'text-slate-300'}`}>{row.rank}</span>
                                        {move !== 0 && (
                                            <span
                                                className={`ml-1.5 text-[11px] ${move > 0 ? 'text-emerald-400' : 'text-slate-500'}`}
                                                aria-label={move > 0 ? `${move} sıra yukarı` : `${-move} sıra aşağı`}
                                            >
                                                {move > 0 ? '▲' : '▼'}{Math.abs(move)}
                                            </span>
                                        )}
                                    </td>
                                    <td className="max-w-0 py-1.5">
                                        <span className="flex items-center gap-2">
                                            <Crest team={row.team} logo={row.team.logo} className="h-5 w-5" />
                                            <span className={`truncate ${isFener ? 'font-semibold text-yellow-50' : 'text-slate-200'}`}>{localizeTeamName(row.team.name)}</span>
                                        </span>
                                    </td>
                                    <td className="py-1.5 text-center tabular-nums text-slate-400">{row.matches}</td>
                                    <td className="py-1.5 text-center tabular-nums text-slate-400">{row.goalDiff > 0 ? '+' : ''}{row.goalDiff}</td>
                                    <td className="py-1.5 pr-4 text-right tabular-nums">
                                        {row.addedPoints > 0 && <span className="mr-1.5 text-[11px] text-emerald-400">+{row.addedPoints}</span>}
                                        <span className={`font-bold ${isFener ? 'text-yellow-400' : 'text-white'}`}>{row.points}</span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <button type="button" onClick={() => setShowFullTable((value) => !value)} className="min-h-11 w-full text-xs font-semibold text-slate-300">
                    {showFullTable ? 'Sadece yarışı göster' : 'Tüm tabloyu göster'}
                </button>
            </div>

            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/5 bg-[var(--standings-dialog-bg)] px-2 py-1">
                <button
                    type="button"
                    disabled={weekIndex === 0}
                    onClick={() => setWeekIndex((value) => value - 1)}
                    aria-label="Önceki hafta"
                    className="flex h-11 w-11 items-center justify-center text-slate-300 disabled:opacity-30"
                >
                    <ChevronLeft className="h-5 w-5" />
                </button>
                <div className="min-w-0 text-center">
                    <p className="text-sm font-semibold text-white" aria-live="polite">{formatWeek(week)}</p>
                    {/* Stays in view while the table above has scrolled away. */}
                    {fener && <p className="text-xs text-yellow-400">Fenerbahçe {fener.rank}. sıra, {fener.points} puan</p>}
                </div>
                <button
                    type="button"
                    disabled={weekIndex >= weeks.length - 1}
                    onClick={() => setWeekIndex((value) => value + 1)}
                    aria-label="Sonraki hafta"
                    className="flex h-11 w-11 items-center justify-center text-slate-300 disabled:opacity-30"
                >
                    <ChevronRight className="h-5 w-5" />
                </button>
            </div>

            <ul className="space-y-2 px-4 pb-2 pt-2">
                {shownMatches.map((match) => {
                    const entry = entries[match.id];
                    return (
                        <li key={match.id} className="rounded-2xl bg-white/5 py-1 pl-3 pr-1">
                            {(entry || !match.postponed) && (
                                <div className="flex min-h-7 items-center justify-between pr-2 text-[11px] text-slate-500">
                                    <span>{match.postponed ? '' : match.timeValid ? matchFormat.format(new Date(match.date)) : 'Günü belli değil'}</span>
                                    {entry && (
                                        <button
                                            type="button"
                                            onClick={() => clear(match.id)}
                                            aria-label={`${localizeTeamName(match.home.name)} - ${localizeTeamName(match.away.name)} skorunu sil`}
                                            className="-my-2 px-2 py-3 font-medium text-slate-300"
                                        >
                                            Sil
                                        </button>
                                    )}
                                </div>
                            )}
                            <GoalRow team={match.home} logo={logos.get(match.home.id)} goals={entry?.home ?? null} onStep={(change) => step(match, 'home', change)} />
                            <GoalRow team={match.away} logo={logos.get(match.away.id)} goals={entry?.away ?? null} onStep={(change) => step(match, 'away', change)} />
                        </li>
                    );
                })}
            </ul>
            {raceMatches.length > 0 && otherMatches.length > 0 && (
                <button type="button" onClick={() => setShowOthers((value) => !value)} className="min-h-11 w-full text-xs font-semibold text-slate-300">
                    {showOthers ? 'Diğer maçları gizle' : `Haftanın diğer ${otherMatches.length} maçını göster`}
                </button>
            )}
            <p className="px-4 pb-4 pt-1 text-[11px] leading-relaxed text-slate-500">
                Puan eşitliğinde önce ikili averaja bakılır. Takımlar aralarındaki bütün maçları oynamadıysa genel averaj geçerlidir.
            </p>
        </div>
    );
};

const LeagueRace = ({ view, seasonStartYear, entries, onEntriesChange }: LeagueRaceProps) => {
    const { modes } = useDataSource();
    const [data, setData] = useState<RaceData | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        const standings = modes.standings === 'cache'
            ? readCachedStandings(seasonStartYear)
            : fetchEspnStandings('super-lig', seasonStartYear);
        Promise.all([standings, fetchLeagueFixtures(seasonStartYear)]).then(([table, matches]) => {
            if (cancelled) return;
            setData(table?.rows.length && matches ? { rows: table.rows, matches } : null);
            setLoading(false);
        });
        return () => { cancelled = true; };
    }, [modes.standings, seasonStartYear]);

    const pending = useMemo(() => getPendingMatches(data?.matches ?? []), [data]);
    const weeks = useMemo(() => groupByWeek(pending), [pending]);

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center" role="status" aria-label="Yükleniyor">
                <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-yellow-400" />
            </div>
        );
    }
    if (!data) return <Notice text="Maç listesi şu anda yüklenemedi. Biraz sonra tekrar deneyebilirsin." />;
    if (weeks.length === 0) return <Notice text="Bu sezon oynanacak lig maçı kalmadı." />;

    const race = pickRaceTeams(data.rows);
    const logos = new Map(data.rows.map((row) => [row.team.id, row.team.logo]));
    return view === 'fixtures'
        ? <RaceFixtures race={race} weeks={weeks} pending={pending} logos={logos} />
        : (
            <WhatIf
                race={race}
                rows={data.rows}
                matches={data.matches}
                weeks={weeks}
                logos={logos}
                entries={entries}
                onEntriesChange={onEntriesChange}
            />
        );
};

export default LeagueRace;
