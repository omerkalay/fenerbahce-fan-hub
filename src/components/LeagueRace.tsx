import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import TitleChances from './TitleChances';
import ShowMoreButton from './ShowMoreButton';
import { fetchEspnStandings, fetchLeagueFixtures } from '../services/api';
import { readCachedStandings } from '../services/api/data-source';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { useShowMore } from '../hooks/useShowMore';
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
    rankFixtureDifficulty,
    type ScoreEntries,
    type ScoreEntry
} from '../utils/leagueRace';
import type { LeagueMatch, LeagueMatchTeam, StandingsRow } from '../types';

const VISIBLE_WEEKS = 6;

interface LeagueRaceProps {
    view: 'fixtures' | 'whatIf' | 'chances';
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

const TeamPicker = ({ label, team, rows, right = false, onPick }: {
    label: string;
    team: StandingsRow;
    rows: StandingsRow[];
    right?: boolean;
    onPick: (teamId: string) => void;
}) => (
    <div className="relative min-w-0 rounded-lg focus-within:outline focus-within:outline-2 focus-within:outline-white">
        <div className={`flex items-center gap-2.5 large:max-[389px]:gap-1.5 ${right ? 'flex-row-reverse text-right' : ''}`} aria-hidden="true">
            <Crest team={team.team} logo={team.team.logo} className="h-9 w-9 large:max-[389px]:h-7 large:max-[389px]:w-7" />
            <div className="min-w-0">
                <p className={`flex items-center gap-1 text-sm font-bold large:max-[389px]:gap-0.5 large:max-[389px]:text-[0.8125rem] ${right ? 'justify-end' : ''} ${isFenerbahceTeamName(team.team.name) ? 'text-yellow-400' : 'text-white'}`}>
                    <span className="truncate">{localizeTeamName(team.team.name)}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                </p>
                <p className="text-xs text-slate-400">{team.rank}. sıra, {team.points} puan</p>
            </div>
        </div>
        {/* The phone's own list opens on a tap anywhere on the team. */}
        <select
            aria-label={label}
            value={team.team.id}
            onChange={(event) => onPick(event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer text-base opacity-0"
        >
            {rows.map((row) => (
                <option key={row.team.id} value={row.team.id} className="bg-slate-900 text-white">
                    {row.rank}. {localizeTeamName(row.team.name)}
                </option>
            ))}
        </select>
    </div>
);

const WeekSide = ({ teamId, otherId, week, raceIds, logos, right = false }: {
    teamId: string;
    otherId: string;
    week: LeagueMatch[];
    raceIds: Set<string>;
    logos: Map<string, string>;
    right?: boolean;
}) => (
    <div className="min-w-0 space-y-2">
        {getTeamMatches(week, teamId).map((match) => {
            const isHome = match.home.id === teamId;
            const opponent = isHome ? match.away : match.home;
            const note = opponent.id === otherId
                ? 'Birbirleriyle'
                : raceIds.has(teamId) && raceIds.has(opponent.id) ? 'Yarış maçı' : null;
            return (
                <div key={match.id} className={`flex items-center gap-2.5 large:max-[389px]:gap-1.5 ${right ? 'flex-row-reverse text-right' : ''}`}>
                    <Crest team={opponent} logo={logos.get(opponent.id)} className="h-7 w-7" />
                    <div className="min-w-0">
                        <p className={`truncate text-sm ${note ? 'font-bold text-white' : 'text-slate-300'}`}>{localizeTeamName(opponent.shortName)}</p>
                        <p className="text-xs text-slate-400">
                            {isHome ? 'İç saha' : 'Deplasman'}
                            {note && <span className="block font-semibold text-slate-300">{note}</span>}
                        </p>
                    </div>
                </div>
            );
        })}
    </div>
);

/** Any two teams face to face, opening with Fenerbahçe against the best placed rival. */
const RaceFixtures = ({ race, rows, weeks, logos }: {
    race: StandingsRow[];
    rows: StandingsRow[];
    weeks: LeagueMatch[][];
    logos: Map<string, string>;
}) => {
    const sorted = useMemo(() => [...rows].sort((a, b) => a.rank - b.rank), [rows]);
    const [pair, setPair] = useState<[string, string]>(() => {
        const own = sorted.find((row) => isFenerbahceTeamName(row.team.name)) ?? sorted[0];
        const rival = sorted.find((row) => row !== own) ?? own;
        return [own.team.id, rival.team.id];
    });
    const showMore = useShowMore();
    const raceIds = new Set(race.map((row) => row.team.id));
    const [left, right] = pair.map((id) => sorted.find((row) => row.team.id === id) ?? sorted[0]);
    const pairWeeks = weeks.filter((week) => pair.some((id) => getTeamMatches(week, id).length > 0));
    const visibleWeeks = showMore.expanded ? pairWeeks : pairWeeks.slice(0, VISIBLE_WEEKS);

    // Picking the team from the other side swaps the two instead of showing it twice.
    const pick = (side: 0 | 1, teamId: string) => setPair((current) => {
        const other = current[1 - side] === teamId ? current[side] : current[1 - side];
        return side === 0 ? [teamId, other] : [other, teamId];
    });

    return (
        <div>
            <div className="sticky top-0 z-10 grid grid-cols-2 gap-4 border-b border-white/10 bg-[var(--standings-dialog-bg)] px-4 py-3">
                <TeamPicker label="Soldaki takım" team={left} rows={sorted} onPick={(id) => pick(0, id)} />
                <TeamPicker label="Sağdaki takım" team={right} rows={sorted} onPick={(id) => pick(1, id)} right />
            </div>
            {pairWeeks.length === 0 && <Notice text="Bu iki takımın oynayacağı lig maçı kalmadı." />}
            <ul aria-label="Kalan maçlar">
                {visibleWeeks.map((week) => (
                    <li key={week[0].id} className="border-b border-white/10 px-4 py-3">
                        <p className="mb-2 text-center text-xs text-slate-400">{formatWeek(week)}</p>
                        <div className="grid grid-cols-2 gap-4">
                            <WeekSide teamId={left.team.id} otherId={right.team.id} week={week} raceIds={raceIds} logos={logos} />
                            <WeekSide teamId={right.team.id} otherId={left.team.id} week={week} raceIds={raceIds} logos={logos} right />
                        </div>
                    </li>
                ))}
            </ul>
            {pairWeeks.length > VISIBLE_WEEKS && <ShowMoreButton {...showMore} />}
        </div>
    );
};

/** The race teams by how strong their remaining opponents are, the hardest run first. */
const FixtureDifficulty = ({ race, rows, matches, logos }: {
    race: StandingsRow[];
    rows: StandingsRow[];
    matches: LeagueMatch[];
    logos: Map<string, string>;
}) => {
    const runs = rankFixtureDifficulty(race, rows, matches);
    if (runs.length < 2) return null;
    return (
        <section className="border-b border-white/10 px-4 pb-2 pt-5" aria-label="Kimin fikstürü daha zor?">
            <h3 className="text-base font-bold text-white">Kimin fikstürü daha zor?</h3>
            <p className="mt-0.5 text-xs text-slate-400">Kalan rakiplerin maç başına puan ortalaması</p>
            <ol className="mt-1">
                {runs.map(({ team, average, topSix, home }, index) => (
                    <li key={team.id} className={`flex items-center gap-3 border-b border-white/5 py-2.5 last:border-0 ${isFenerbahceTeamName(team.name) ? 'text-yellow-400' : 'text-white'}`}>
                        <span className="w-5 shrink-0 text-center text-sm tabular-nums text-slate-400">{index + 1}</span>
                        <Crest team={team} logo={logos.get(team.id)} className="h-7 w-7" />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{localizeTeamName(team.name)}</span>
                            <span className="block text-xs text-slate-400">İlk 6’yla {topSix} maç, {home} iç saha</span>
                        </span>
                        <span className="shrink-0 text-sm font-bold tabular-nums">
                            {average.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                    </li>
                ))}
            </ol>
        </section>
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
            <span className={`min-w-0 flex-1 truncate text-sm ${isFenerbahceTeamName(team.name) ? 'font-semibold text-yellow-400' : 'text-white'}`}>{name}</span>
            <button type="button" className={button} disabled={goals === 0} onClick={() => onStep(-1)} aria-label={`${name} golünü azalt`}>
                <Minus className="h-4 w-4" />
            </button>
            <span className="w-5 text-center text-base font-bold tabular-nums text-white" aria-live="polite">{goals ?? '-'}</span>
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
                        <button type="button" onClick={() => onEntriesChange({})} className="min-h-11 shrink-0 text-xs font-semibold text-slate-300">
                            Hepsini sil
                        </button>
                    )}
                </div>
                <table className="w-full border-collapse text-left text-sm" aria-label="Tahmini puan durumu">
                    <thead>
                        <tr className="text-xs text-slate-400">
                            <th className="w-14 py-1 pl-4 font-normal large:w-12">Sıra</th>
                            <th className="py-1 font-normal">Takım</th>
                            <th className="w-9 py-1 text-center font-normal large:w-7">O</th>
                            <th className="w-11 py-1 text-center font-normal">AV</th>
                            <th className="w-20 py-1 pr-4 text-right font-normal large:w-16">Puan</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visibleRows.map((row) => {
                            const isFener = isFenerbahceTeamName(row.team.name);
                            const move = row.previousRank - row.rank;
                            return (
                                <tr key={row.team.id} >
                                    <td className="py-1.5 pl-4 tabular-nums">
                                        <span className={`font-bold ${isFener ? 'text-yellow-400' : 'text-slate-300'}`}>{row.rank}</span>
                                        {move !== 0 && (
                                            <span
                                                className={`ml-1.5 text-xs ${move > 0 ? 'text-emerald-400' : 'text-slate-400'}`}
                                                aria-label={move > 0 ? `${move} sıra yukarı` : `${-move} sıra aşağı`}
                                            >
                                                {move > 0 ? '▲' : '▼'}{Math.abs(move)}
                                            </span>
                                        )}
                                    </td>
                                    <td className="max-w-0 py-1.5">
                                        <span className="flex items-center gap-2">
                                            <Crest team={row.team} logo={row.team.logo} className="h-5 w-5" />
                                            <span className={`truncate ${isFener ? 'font-semibold text-white' : 'text-white'}`}>{localizeTeamName(row.team.name)}</span>
                                        </span>
                                    </td>
                                    <td className="py-1.5 text-center tabular-nums text-slate-400">{row.matches}</td>
                                    <td className="py-1.5 text-center tabular-nums text-slate-400">{row.goalDiff > 0 ? '+' : ''}{row.goalDiff}</td>
                                    <td className="py-1.5 pr-4 text-right tabular-nums">
                                        {row.addedPoints > 0 && <span className="mr-1.5 text-xs text-emerald-400">+{row.addedPoints}</span>}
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

            <ul className="divide-y divide-white/10 px-4">
                {shownMatches.map((match) => {
                    const entry = entries[match.id];
                    return (
                        <li key={match.id} className="py-2">
                            {/* Always takes its space, so the buttons don't jump under the finger. */}
                            <div className="flex min-h-7 items-center justify-between text-xs text-slate-400">
                                <span>{!match.postponed && match.timeValid ? matchFormat.format(new Date(match.date)) : ''}</span>
                                {entry && (
                                    <button
                                        type="button"
                                        onClick={() => clear(match.id)}
                                        aria-label={`${localizeTeamName(match.home.name)} - ${localizeTeamName(match.away.name)} skorunu sil`}
                                        className="-my-2 -mr-2 px-4 py-3 font-semibold text-slate-300"
                                    >
                                        Sil
                                    </button>
                                )}
                            </div>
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
            <p className="px-4 pb-4 pt-1 text-xs leading-relaxed text-slate-400">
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

    const weeks = useMemo(() => groupByWeek(getPendingMatches(data?.matches ?? [])), [data]);

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center" role="status" aria-label="Yükleniyor">
                <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-yellow-400" />
            </div>
        );
    }
    if (!data) return <Notice text="Maç listesi şu anda yüklenemedi. Biraz sonra tekrar deneyebilirsin." />;
    if (weeks.length === 0) return <Notice text="Bu sezon oynanacak lig maçı kalmadı." />;

    if (view === 'chances') return <TitleChances rows={data.rows} matches={data.matches} seasonStartYear={seasonStartYear} />;

    const race = pickRaceTeams(data.rows);
    const logos = new Map(data.rows.map((row) => [row.team.id, row.team.logo]));
    return view === 'fixtures'
        ? (
            <>
                <FixtureDifficulty race={race} rows={data.rows} matches={data.matches} logos={logos} />
                <RaceFixtures race={race} rows={data.rows} weeks={weeks} logos={logos} />
            </>
        )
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
