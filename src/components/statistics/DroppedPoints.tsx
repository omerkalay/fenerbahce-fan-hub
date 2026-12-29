import { useMemo, useRef, useState } from 'react';
import { useLeagueMatches } from '../../hooks/useLeagueMatches';
import { useShowMore } from '../../hooks/useShowMore';
import type { DroppedLead } from '../../types';
import { shortTeamName } from '../../utils/localize';
import { isFenerbahce } from '../../utils/uefaTies';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import SectionTabs from '../SectionTabs';
import ShowMoreButton from '../ShowMoreButton';
import TeamButton from '../clubs/TeamButton';
import TeamCrest from '../TeamCrest';

const COLLAPSED_COUNT = 3;

type Tab = 'own' | 'league';

const TABS: Array<{ id: Tab; label: string }> = [
    { id: 'own', label: 'Fenerbahçe' },
    { id: 'league', label: 'Süper Lig' }
];

const sumPoints = (matches: DroppedLead[]) => matches.reduce((total, { points }) => total + points, 0);
/** The home club's goals first, as on a scoreboard. */
const formatScore = ({ own, other }: DroppedLead['score'], isHome: boolean) => (isHome ? `${own}-${other}` : `${other}-${own}`);

/** League matches that were led and not won: ours one by one, and what each club lost that way. */
const DroppedPoints = () => {
    const data = useLeagueMatches();
    const sectionRef = useRef<HTMLElement>(null);
    const [tab, setTab] = useState<Tab>('own');
    const showMore = useShowMore();
    const clubs = useMemo(() => Object.entries(data?.teams ?? {})
        .map(([id, name]) => ({
            id,
            name: shortTeamName(name),
            points: sumPoints((data?.droppedLeads ?? []).filter(({ teamId }) => teamId === id))
        }))
        .sort((left, right) => right.points - left.points || left.name.localeCompare(right.name, 'tr')), [data]);
    if (!data?.droppedLeads?.length) return null;

    const own = data.droppedLeads.filter(({ teamId }) => isFenerbahce(teamId));
    const crestOf = (id: string) => ({ id, name: shortTeamName(data.teams[id]), logo: buildEspnTeamLogoUrl(id) ?? '' });
    const item = 'border-b border-white/5 last:border-0';
    const row = 'flex box-content min-h-9 w-full items-center gap-3 py-3 text-left';

    const renderList = (id: Tab) => {
        const count = id === 'own' ? own.length : clubs.length;
        return (
            <>
                {id === 'own' && count === 0 && <p className="py-6 text-center text-sm text-slate-400">Öne geçip puan kaçırdığımız maç yok.</p>}
                <ul className="mt-1">
                    {id === 'own' ? own.slice(0, showMore.expanded ? undefined : COLLAPSED_COUNT).map((match) => (
                        <li key={match.matchId} className={item}>
                            <TeamButton teamId={match.opponentId} className={row}>
                                <TeamCrest team={crestOf(match.opponentId)} className="h-7 w-7" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-semibold text-white">{crestOf(match.opponentId).name}</span>
                                    <span className="block text-xs text-[var(--app-muted)]">{formatScore(match.lead, match.isHome)} öndeydik, {formatScore(match.score, match.isHome)} bitti</span>
                                </span>
                                <span className="shrink-0 text-sm font-bold tabular-nums text-white">{match.points} puan</span>
                            </TeamButton>
                        </li>
                    )) : clubs.slice(0, showMore.expanded ? undefined : COLLAPSED_COUNT).map((club) => (
                        <li key={club.id} className={`${item} ${isFenerbahce(club.id) ? 'text-yellow-400' : 'text-white'}`}>
                            <TeamButton teamId={club.id} className={row}>
                                <span className="w-5 shrink-0 text-center text-sm font-normal tabular-nums text-slate-400">{clubs.findIndex(({ points }) => points === club.points) + 1}</span>
                                <TeamCrest team={crestOf(club.id)} className="h-7 w-7" />
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{club.name}</span>
                                <span className="shrink-0 text-sm font-bold tabular-nums">{club.points} puan</span>
                            </TeamButton>
                        </li>
                    ))}
                </ul>
                {count > COLLAPSED_COUNT && <ShowMoreButton {...showMore} />}
            </>
        );
    };

    return (
        <section ref={sectionRef} className="page-section" aria-label="Kaçan Puanlar">
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-white">Kaçan Puanlar</h3>
                <p className="shrink-0 text-base font-bold tabular-nums text-yellow-400">{sumPoints(own)} puan</p>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">{tab === 'own' ? 'Öne geçip kazanamadığımız lig maçları' : 'Öne geçip kazanılamayan maçlarda giden puan'}</p>
            <SectionTabs label="Kaçan puan listesi" tabs={TABS} value={tab} onChange={setTab} renderTab={renderList} areaRef={sectionRef} passOn className="mt-3" />
        </section>
    );
};

export default DroppedPoints;
