import { useState } from 'react';
import LiveScore from './LiveScore';
import TeamButton from './clubs/TeamButton';
import TeamCrest from './TeamCrest';
import TeamProfileSheet from './TeamProfileSheet';
import { usePlayedMatches } from '../hooks/usePlayedMatches';
import { useStandings } from '../hooks/useStandings';
import { shortTeamName } from '../utils/localize';
import { isFenerbahceRow } from '../utils/standings';
import { isFenerbahce } from '../utils/uefaTies';
import { buildTableView, pickBigMatches, type TableView } from '../utils/tableViews';
import type { LeagueMatch, StandingsData, StandingsRow } from '../types';

interface CustomStandingsProps {
    league: string;
    /** ESPN's name for the league, for the match lists in a team's profile. */
    leagueSlug: string;
    leagueName: string;
    seasonStartYear: number;
    standingsData?: StandingsData | null;
    /** Running score by team id. */
    liveScores?: Record<string, string>;
}

/* ── Zone configs ───────────────────────────────────────── */

interface Zone {
    ranks: number[];
    color: string;
    label: string;
}

const SUPERLIG_ZONES: Zone[] = [
    { ranks: [1], color: 'bg-blue-500', label: 'Şampiyonlar Ligi' },
    { ranks: [2], color: 'bg-blue-400', label: 'ŞL Eleme' },
    { ranks: [3], color: 'bg-orange-400', label: 'Avrupa Ligi Eleme' },
    { ranks: [4], color: 'bg-emerald-400', label: 'Konferans Ligi Eleme' },
    { ranks: [16, 17, 18], color: 'bg-red-500', label: 'Küme Düşme' },
];

const EUROPA_ZONES: Zone[] = [
    { ranks: [1, 2, 3, 4, 5, 6, 7, 8], color: 'bg-green-500', label: 'Son 16' },
    { ranks: [9, 10, 11, 12, 13, 14, 15, 16], color: 'bg-blue-400', label: 'Playoff (Seribaşı)' },
    { ranks: [17, 18, 19, 20, 21, 22, 23, 24], color: 'bg-orange-400', label: 'Playoff (Seribaşı Değil)' },
    { ranks: [25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36], color: 'bg-red-500', label: 'Elendi' },
];

const getZones = (league: string): Zone[] =>
    league === 'superlig' ? SUPERLIG_ZONES : EUROPA_ZONES;

/* ── Views ──────────────────────────────────────────────── */

const VIEWS: Array<{ id: TableView; label: string }> = [
    { id: 'all', label: 'Genel' },
    { id: 'home', label: 'İç saha' },
    { id: 'away', label: 'Deplasman' },
    { id: 'big', label: 'Büyükler' },
];

const BigMatchList = ({ matches, rows }: { matches: LeagueMatch[]; rows: StandingsRow[] }) => {
    const teamOf = ({ id, name }: LeagueMatch['home']) => rows.find((row) => row.team.id === id)?.team ?? { id, name, logo: '' };
    return (
        <section className="px-4 pt-5" aria-label="Oynanan maçlar">
            <h3 className="text-xs text-slate-400">Oynanan maçlar</h3>
            <ul>
                {matches.map((match) => {
                    const home = teamOf(match.home);
                    const away = teamOf(match.away);
                    const isOurs = isFenerbahce(home.id) || isFenerbahce(away.id);
                    return (
                        <li key={match.id} className={`flex items-center gap-1.5 border-b border-white/5 py-3 text-sm last:border-0 min-[360px]:gap-2 large:gap-1 large:max-[389px]:text-[0.8125rem] ${isOurs ? 'font-semibold text-white' : 'text-slate-400'}`}>
                            <TeamButton teamId={home.id} className="flex min-w-0 flex-1 items-center justify-end gap-1.5 min-[360px]:gap-2 large:gap-1">
                                <span className="min-w-0 truncate">{shortTeamName(home.name)}</span>
                                <TeamCrest team={home} className="h-6 w-6" />
                            </TeamButton>
                            <span className="w-9 shrink-0 text-center font-bold tabular-nums text-white min-[360px]:w-11 large:w-9">{match.homeGoals}-{match.awayGoals}</span>
                            <TeamButton teamId={away.id} className="flex min-w-0 flex-1 items-center gap-1.5 min-[360px]:gap-2 large:gap-1">
                                <TeamCrest team={away} className="h-6 w-6" />
                                <span className="min-w-0 truncate">{shortTeamName(away.name)}</span>
                            </TeamButton>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

/* ── Columns ────────────────────────────────────────────── */

/** The line is a shadow because a collapsed border does not stay with a sticky head. */
const HEAD = 'py-2.5 font-normal shadow-[inset_0_-1px_0_var(--app-border)]';
const CELL = 'py-[11px]';
/** Too many numbers for a phone; there they are in the team's profile. */
const WIDE_ONLY = 'w-12 max-sm:hidden';
/** The narrowest phones need the room for the team's name and running score. */
const MATCHES = 'w-9 max-[379px]:hidden sm:w-12';

const CustomStandings = ({
    league,
    leagueSlug,
    leagueName,
    seasonStartYear,
    standingsData,
    liveScores
}: CustomStandingsProps) => {
    const externallyManaged = standingsData !== undefined;
    const { rows: standings, loading, error } = useStandings(league, seasonStartYear, !externallyManaged);
    const [openTeamId, setOpenTeamId] = useState<string | null>(null);
    const hasViews = league === 'superlig';
    const [view, setView] = useState<TableView>('all');
    const { played, failed } = usePlayedMatches(leagueSlug, seasonStartYear, hasViews && view !== 'all');

    const rows = externallyManaged ? standingsData?.rows ?? [] : standings;

    if (!externallyManaged && loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-yellow-400"></div>
            </div>
        );
    }

    if (!externallyManaged && error) {
        return (
            <div className="text-center text-red-400 py-8">
                <p>{error}</p>
            </div>
        );
    }

    if (rows.length === 0) {
        return (
            <div className="px-5 py-12 text-center text-sm text-slate-400">
                Puan durumu henüz yayınlanmadı.
            </div>
        );
    }

    const zones = getZones(league);
    const shownRows = view === 'all' ? rows : played && buildTableView(rows, played, view);
    const bigMatches = view === 'big' && played ? pickBigMatches(played) : [];
    const openRow = rows.find((row) => row.team.id === openTeamId);

    return (
        <div className="w-full pb-4">
            {hasViews && (
                <div role="group" aria-label="Tablo türü" className="flex gap-1.5 px-4 py-3 min-[360px]:gap-2">
                    {VIEWS.map(({ id, label }) => (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={view === id}
                            onClick={() => setView(id)}
                            className={`min-h-9 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold transition-colors min-[360px]:px-3 min-[380px]:text-sm large:px-2.5 large:text-xs ${view === id
                                ? 'bg-yellow-400 text-black'
                                : 'bg-white/10 text-white hover:bg-white/15'}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            )}

            {shownRows ? (
                <table className="w-full table-fixed border-collapse text-center text-sm tabular-nums">
                    <thead className="standings-table-head sticky top-0 z-10 text-xs text-slate-400">
                        <tr>
                            <th className={`${HEAD} w-11`}><span className="sr-only">Sıra</span></th>
                            <th className={HEAD}><span className="sr-only">Takım</span></th>
                            <th className={`${HEAD} ${MATCHES}`}>O</th>
                            <th className={`${HEAD} ${WIDE_ONLY}`}>G</th>
                            <th className={`${HEAD} ${WIDE_ONLY}`}>B</th>
                            <th className={`${HEAD} ${WIDE_ONLY}`}>M</th>
                            <th className={`${HEAD} w-11 sm:w-14`}>AV</th>
                            <th className={`${HEAD} w-12 pr-3`}>P</th>
                        </tr>
                    </thead>
                    <tbody>
                        {shownRows.map((row) => {
                            const isFener = isFenerbahceRow(row);
                            const zone = view === 'all' && zones.find(({ ranks }) => ranks.includes(row.rank));

                            return (
                                // The button in the row is the keyboard's way in; its click lands here too.
                                <tr
                                    key={row.team.id}
                                    onClick={() => setOpenTeamId(row.team.id)}
                                    className={`cursor-pointer border-b border-white/5 transition-colors last:border-0 hover:bg-white/[0.03] active:bg-white/5 ${isFener ? 'font-bold text-yellow-400' : 'text-slate-400'}`}
                                >
                                    <td className="relative p-0">
                                        {zone && <span className={`absolute inset-y-0 left-0 w-1 ${zone.color}`} aria-hidden="true" />}
                                        <span className="pl-1">{row.rank}</span>
                                    </td>
                                    <td className="p-0">
                                        <button type="button" aria-haspopup="dialog" className={`${CELL} flex w-full min-w-0 items-center gap-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-yellow-400`}>
                                            <TeamCrest team={row.team} className="h-6 w-6 min-[360px]:h-7 min-[360px]:w-7" />
                                            <span className="flex min-w-0 items-baseline gap-2">
                                                <span className={`truncate text-sm ${isFener ? '' : 'text-white'}`}>{shortTeamName(row.team.name)}</span>
                                                <LiveScore score={liveScores?.[row.team.id]} />
                                            </span>
                                        </button>
                                    </td>
                                    <td className={`${CELL} ${MATCHES}`}>{row.matches}</td>
                                    <td className={`${CELL} ${WIDE_ONLY}`}>{row.wins}</td>
                                    <td className={`${CELL} ${WIDE_ONLY}`}>{row.draws}</td>
                                    <td className={`${CELL} ${WIDE_ONLY}`}>{row.losses}</td>
                                    <td className={CELL}>{row.goalDiff > 0 ? '+' : ''}{row.goalDiff}</td>
                                    <td className={`${CELL} pr-3 text-sm font-bold ${isFener ? '' : 'text-white'}`}>{row.points}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            ) : (
                <p className="px-5 py-12 text-center text-sm text-slate-400" role="status">
                    {failed ? 'Maçlar şu anda yüklenemedi.' : 'Maçlar yükleniyor'}
                </p>
            )}

            {view === 'all' && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1.5 px-4 pt-4 text-xs text-slate-400">
                    {zones.map((zone) => (
                        <li key={zone.label} className="flex items-center gap-2">
                            <span className={`h-3 w-1 ${zone.color}`} aria-hidden="true" />
                            {zone.label}
                        </li>
                    ))}
                </ul>
            )}

            {bigMatches.length > 0 && <BigMatchList matches={bigMatches} rows={rows} />}

            {openRow && (
                <TeamProfileSheet
                    key={openRow.team.id}
                    row={openRow}
                    rows={rows}
                    leagueName={leagueName}
                    leagueSlug={leagueSlug}
                    seasonStartYear={seasonStartYear}
                    onClose={() => setOpenTeamId(null)}
                />
            )}
        </div>
    );
};

export default CustomStandings;
