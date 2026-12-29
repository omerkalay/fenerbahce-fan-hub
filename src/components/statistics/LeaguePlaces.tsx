import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useLeagueMatches } from '../../hooks/useLeagueMatches';
import { useShowMore } from '../../hooks/useShowMore';
import { shortTeamName } from '../../utils/localize';
import { rankLeaguePlaces, type LeaguePlace } from '../../utils/leaguePlaces';
import { isFenerbahce } from '../../utils/uefaTies';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import BottomSheet from '../BottomSheet';
import ShowMoreButton from '../ShowMoreButton';
import TeamButton from '../clubs/TeamButton';
import TeamCrest from '../TeamCrest';

const COLLAPSED_COUNT = 3;
const SHEET_COUNT = 5;

/** Our place in the league in each statistic; a tap opens the best five. */
const LeaguePlaces = () => {
    const data = useLeagueMatches();
    const places = useMemo(() => rankLeaguePlaces(data?.totals), [data]);
    const showMore = useShowMore();
    const [open, setOpen] = useState<LeaguePlace | null>(null);
    if (!data || places.length === 0) return null;

    const teamOf = (id: string) => {
        const name = shortTeamName(data.teams[id]);
        return { id, name, logo: buildEspnTeamLogoUrl(id) ?? '' };
    };

    return (
        <section className="page-section" aria-label="Ligde Kaçıncıyız?">
            <h3 className="text-base font-bold text-white">Ligde Kaçıncıyız?</h3>
            <p className="mt-0.5 text-xs text-slate-400">Süper Lig, bu sezon</p>
            <ul className="mt-1">
                {places.slice(0, showMore.expanded ? undefined : COLLAPSED_COUNT).map((item) => {
                    const own = item.clubs.find(({ teamId }) => isFenerbahce(teamId))!;
                    // The club to beat, or the one closest behind when that is us.
                    const other = item.clubs.find(({ teamId }) => !isFenerbahce(teamId))!;
                    const otherTeam = teamOf(other.teamId);
                    const role = item.place > 1 ? 'Lider' : other.place === 1 ? 'Ortağımız' : 'İkinci';
                    return (
                        <li key={item.id} className="border-b border-white/5 last:border-0">
                            <button type="button" aria-haspopup="dialog" onClick={() => setOpen(item)} className="flex w-full items-center gap-3 py-3 text-left">
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-semibold text-white">
                                        {item.label} <span className="ml-1 font-normal tabular-nums text-slate-400">{own.text}</span>
                                    </span>
                                    <span className="mt-1 flex items-center gap-1.5 text-xs text-[var(--app-muted)]">
                                        <TeamCrest team={otherTeam} className="h-4 w-4" />
                                        <span className="truncate">{role} {otherTeam.name}, {other.text}</span>
                                    </span>
                                </span>
                                <span className={`shrink-0 text-sm font-bold tabular-nums ${item.place === 1 ? 'text-yellow-400' : 'text-white'}`}>{item.place}. sıra</span>
                                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                            </button>
                        </li>
                    );
                })}
            </ul>
            {places.length > COLLAPSED_COUNT && <ShowMoreButton {...showMore} />}
            {open && (
                <BottomSheet title={open.label} subtitle="Süper Lig, bu sezon" onClose={() => setOpen(null)}>
                    <ol className="px-5">
                        {open.clubs.map(({ teamId, place, text }, index) => {
                            const own = isFenerbahce(teamId);
                            if (index >= SHEET_COUNT && !own) return null;
                            const team = teamOf(teamId);
                            return (
                                <li key={teamId} className={`border-b border-[var(--app-border)] text-sm last:border-0 ${own ? 'text-yellow-400' : 'text-[var(--app-text)]'}`}>
                                    <TeamButton teamId={teamId} className="flex w-full items-center gap-3 py-3 text-left">
                                        <span className="w-5 shrink-0 text-center tabular-nums text-[var(--app-muted)]">{place}</span>
                                        <TeamCrest team={team} className="h-7 w-7" />
                                        <span className="min-w-0 flex-1 truncate font-semibold">{team.name}</span>
                                        <span className="shrink-0 font-bold tabular-nums">{text}</span>
                                    </TeamButton>
                                </li>
                            );
                        })}
                    </ol>
                </BottomSheet>
            )}
        </section>
    );
};

export default LeaguePlaces;
