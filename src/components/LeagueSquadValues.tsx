import { useEffect, useState } from 'react';
import { useDataSource } from '../contexts/dataSourceContextDef';
import { fetchEspnStandings } from '../services/api';
import { readCachedStandings } from '../services/api/data-source';
import type { ClubSquadValue, StandingsRow } from '../types';
import { shortTeamName } from '../utils/localize';
import { formatMarketValue } from '../utils/marketValue';
import { isFenerbahce } from '../utils/uefaTies';
import { buildEspnTeamLogoUrl } from '../utils/uefaTeamCrest';
import TeamButton from './clubs/TeamButton';
import TeamCrest from './TeamCrest';

interface LeagueSquadValuesProps {
    /** Already sorted, the most valuable squad first. */
    clubs: Array<ClubSquadValue & { teamId: string }>;
    seasonStartYear: number;
    /** The running table, while league matches are on. */
    liveRows?: StandingsRow[];
}

/** The league's clubs by squad value, each with its place in the table. */
const LeagueSquadValues = ({ clubs, seasonStartYear, liveRows }: LeagueSquadValuesProps) => {
    const { modes } = useDataSource();
    const [savedRows, setSavedRows] = useState<StandingsRow[]>([]);

    useEffect(() => {
        let active = true;
        const table = modes.standings === 'cache'
            ? readCachedStandings(seasonStartYear)
            : fetchEspnStandings('super-lig', seasonStartYear);
        // Without the table the places are left out.
        table.then((loaded) => active && setSavedRows(loaded?.rows ?? []), () => undefined);
        return () => {
            active = false;
        };
    }, [modes.standings, seasonStartYear]);

    const rows = liveRows ?? savedRows;
    const highest = clubs[0]?.total ?? 0;

    return (
        <div className="px-4 pb-4">
            <ol>
                {clubs.map(({ teamId, name, total }, index) => {
                    const own = isFenerbahce(teamId);
                    const row = rows.find(({ team }) => String(team.id) === teamId);
                    const tone = own ? 'text-yellow-400' : 'text-white';
                    return (
                        <li key={teamId} className="border-b border-white/5 last:border-0">
                            <TeamButton teamId={teamId} className="flex w-full items-center gap-3 py-2.5 text-left">
                                <span className="w-5 shrink-0 text-center text-sm font-medium tabular-nums text-slate-400">{index + 1}</span>
                                <TeamCrest team={row?.team ?? { id: teamId, name, logo: buildEspnTeamLogoUrl(teamId) ?? '' }} className="h-7 w-7" />
                                <span className="min-w-0 flex-1">
                                    <span className={`flex items-baseline justify-between gap-2 text-sm ${tone}`}>
                                        <span className="truncate font-semibold">{shortTeamName(name)}</span>
                                        <span className="shrink-0 font-bold tabular-nums">{formatMarketValue(total)}</span>
                                    </span>
                                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[var(--app-wash-strong)]" aria-hidden="true">
                                        <span className={`block h-full rounded-full ${own ? 'bg-yellow-400' : 'bg-slate-400'}`} style={{ width: `${(total / highest) * 100}%` }} />
                                    </span>
                                    {row && <span className="mt-1 block text-xs text-[var(--app-muted)]">Ligde {row.rank}. sırada</span>}
                                </span>
                            </TeamButton>
                        </li>
                    );
                })}
            </ol>
            <p className="mt-3 text-xs text-[var(--app-subtle)]">Değerler SofaScore tahminidir, ayda bir yenilenir.</p>
        </div>
    );
};

export default LeagueSquadValues;
