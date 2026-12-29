import { ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { useLeagueMatches } from '../../hooks/useLeagueMatches';
import { useShowMore } from '../../hooks/useShowMore';
import type { LeaguePenalty } from '../../types';
import { shortTeamName } from '../../utils/localize';
import { localizePlayerName } from '../../utils/playerDisplay';
import { isFenerbahce } from '../../utils/uefaTies';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import BottomSheet from '../BottomSheet';
import SectionTabs from '../SectionTabs';
import ShowMoreButton from '../ShowMoreButton';
import PlayerButton from '../player/PlayerButton';
import TeamCrest from '../TeamCrest';

const COLLAPSED_COUNT = 3;

type Tab = 'for' | 'against';

const TABS: Array<{ id: Tab; label: string }> = [
    { id: 'for', label: 'Lehine' },
    { id: 'against', label: 'Aleyhine' }
];

interface ClubRow {
    id: string;
    name: string;
    /** Newest first. */
    penalties: LeaguePenalty[];
    scored: number;
}

const rankClubs = (teams: Record<string, string>, penalties: LeaguePenalty[], tab: Tab): ClubRow[] => Object.entries(teams)
    .map(([id, name]) => {
        const own = penalties.filter((penalty) => (tab === 'for' ? penalty.teamId : penalty.opponentId) === id);
        return { id, name: shortTeamName(name), penalties: own, scored: own.filter((penalty) => penalty.scored).length };
    })
    .sort((left, right) => right.penalties.length - left.penalties.length
        || right.scored - left.scored
        || left.name.localeCompare(right.name, 'tr'));

const Dot = ({ scored, own = false }: { scored: boolean; own?: boolean }) => {
    const tone = scored
        ? own ? 'bg-yellow-400' : 'bg-slate-300'
        : own ? 'border-2 border-yellow-400/70' : 'border-2 border-slate-500';
    return <span className={`h-3 w-3 shrink-0 rounded-full ${tone}`} aria-hidden="true" />;
};

const crestOf = (id: string, name: string) => ({ id, name, logo: buildEspnTeamLogoUrl(id) ?? '' });
const formatDay = (date: string) => new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });

/** How many penalties each league club was given and gave away, and whether they went in. */
const PenaltyTable = () => {
    const data = useLeagueMatches();
    const sectionRef = useRef<HTMLElement>(null);
    const [tab, setTab] = useState<Tab>('for');
    const showMore = useShowMore();
    const [open, setOpen] = useState<{ club: ClubRow; tab: Tab } | null>(null);
    if (!data?.penalties?.length) return null;
    const { penalties, teams } = data;

    const renderList = (id: Tab) => {
        const clubs = rankClubs(teams, penalties, id);
        return (
            <ul className="mt-1">
                {clubs.slice(0, showMore.expanded ? undefined : COLLAPSED_COUNT).map((club) => {
                    const own = isFenerbahce(club.id);
                    const count = club.penalties.length;
                    const tone = own ? 'text-yellow-400' : 'text-white';
                    return (
                        <li key={club.id} className="border-b border-white/5 last:border-0">
                            <button
                                type="button"
                                aria-haspopup="dialog"
                                aria-label={`${club.name}: ${count} penaltı, ${club.scored} gol`}
                                disabled={count === 0}
                                onClick={() => setOpen({ club, tab: id })}
                                className="flex w-full items-center gap-3 py-3 text-left"
                            >
                                <TeamCrest team={crestOf(club.id, club.name)} className="h-7 w-7" />
                                <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${tone}`}>{club.name}</span>
                                <span className="flex max-w-36 shrink-0 flex-wrap justify-end gap-1.5">
                                    {[...club.penalties].sort((left, right) => Number(right.scored) - Number(left.scored)).map((penalty, place) => (
                                        <Dot key={place} scored={penalty.scored} own={own} />
                                    ))}
                                </span>
                                <span className={`w-5 shrink-0 text-right text-base font-bold tabular-nums ${tone}`}>{count}</span>
                                <ChevronRight className={`-ml-1 h-4 w-4 shrink-0 text-slate-400 ${count === 0 ? 'invisible' : ''}`} aria-hidden="true" />
                            </button>
                        </li>
                    );
                })}
            </ul>
        );
    };

    return (
        <section ref={sectionRef} className="page-section" aria-label="Penaltı Tablosu">
            <h3 className="text-base font-bold text-white">Penaltı Tablosu</h3>
            <p className="mt-0.5 text-xs text-slate-500">Süper Lig, {data.matchIds?.length ?? 0} maçta {penalties.length} penaltı</p>
            <SectionTabs label="Penaltı listesi" tabs={TABS} value={tab} onChange={setTab} renderTab={renderList} areaRef={sectionRef} passOn className="mt-3" />
            <div className="flex min-h-11 items-center gap-4 border-t border-white/5 text-xs text-slate-400">
                <span className="flex items-center gap-1.5"><Dot scored />Gol</span>
                <span className="flex items-center gap-1.5"><Dot scored={false} />Kaçtı</span>
                <ShowMoreButton {...showMore} className="ml-auto" />
            </div>
            {open && (
                <BottomSheet
                    title={open.club.name}
                    subtitle={`${open.tab === 'for' ? 'Lehine' : 'Aleyhine'} ${open.club.penalties.length} penaltı, ${open.club.scored} gol`}
                    onClose={() => setOpen(null)}
                >
                    <ul className="px-5">
                        {open.club.penalties.map((penalty, index) => {
                            const otherId = open.tab === 'for' ? penalty.opponentId : penalty.teamId;
                            const other = shortTeamName(teams[otherId]);
                            return (
                                <li key={index} className="border-b border-[var(--app-border)] last:border-0">
                                    <PlayerButton name={localizePlayerName(penalty.player)} club={{ teamId: penalty.teamId }} className="flex w-full items-center gap-3 py-3">
                                        <TeamCrest team={crestOf(otherId, other)} className="h-7 w-7" />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[15px] font-semibold text-[var(--app-text)]">{localizePlayerName(penalty.player) || 'Penaltı'}</span>
                                            <span className="block truncate text-xs text-[var(--app-muted)]">{other} maçı · {formatDay(penalty.date)} · {penalty.clock.replace("'+", '+')}</span>
                                        </span>
                                        <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-[var(--app-text-soft)]"><Dot scored={penalty.scored} />{penalty.scored ? 'Gol' : 'Kaçtı'}</span>
                                    </PlayerButton>
                                </li>
                            );
                        })}
                    </ul>
                </BottomSheet>
            )}
        </section>
    );
};

export default PenaltyTable;
