import { useMemo, useRef, useState } from 'react';
import { useLeagueMatches } from '../../hooks/useLeagueMatches';
import { useShowMore } from '../../hooks/useShowMore';
import type { MatchTurn } from '../../types';
import { shortTeamName } from '../../utils/localize';
import { isFenerbahce } from '../../utils/uefaTies';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import SectionTabs from '../SectionTabs';
import ShowMoreButton from '../ShowMoreButton';
import TeamButton from '../clubs/TeamButton';
import TeamCrest from '../TeamCrest';

const COLLAPSED_COUNT = 3;

type Tab = 'own' | 'league';
type Side = 'lost' | 'saved';

const SIDES: Record<Side, { button: string; title: string; notes: Record<Tab, string>; gap: string; empty: string }> = {
    lost: {
        button: 'Kaçan',
        title: 'Kaçan Puanlar',
        notes: { own: 'Öne geçip kazanamadığımız lig maçları', league: 'Takımların öne geçip kazanamadığı maçlarda giden puanlar' },
        gap: 'öndeydik',
        empty: '{text.empty}'
    },
    saved: {
        button: 'Kurtarılan',
        title: 'Kurtarılan Puanlar',
        notes: { own: 'Geriye düşüp puan aldığımız lig maçları', league: 'Takımların geriye düştüğü maçlardan çıkardığı puanlar' },
        gap: 'gerideydik',
        empty: 'Geriye düşüp puan aldığımız maç yok.'
    }
};

const TABS: Array<{ id: Tab; label: string }> = [
    { id: 'own', label: 'Fenerbahçe' },
    { id: 'league', label: 'Süper Lig' }
];

const sumPoints = (matches: MatchTurn[]) => matches.reduce((total, { points }) => total + points, 0);
/** The home club's goals first, as on a scoreboard. */
const formatScore = ({ own, other }: MatchTurn['score'], isHome: boolean) => (isHome ? `${own}-${other}` : `${other}-${own}`);

/** League points lost after leading and saved after trailing: our matches one by one, and every club's sum. */
const DroppedPoints = () => {
    const data = useLeagueMatches();
    const sectionRef = useRef<HTMLElement>(null);
    const [tab, setTab] = useState<Tab>('own');
    const [openSide, setSide] = useState<Side>('lost');
    const showMore = useShowMore();
    const hasSides = Boolean(data?.comebacks?.length);
    const side = hasSides ? openSide : 'lost';
    const turns = side === 'saved' ? data?.comebacks : data?.droppedLeads;
    const clubs = useMemo(() => Object.entries(data?.teams ?? {})
        .map(([id, name]) => ({
            id,
            name: shortTeamName(name),
            points: sumPoints((turns ?? []).filter(({ teamId }) => teamId === id))
        }))
        .sort((left, right) => right.points - left.points || left.name.localeCompare(right.name, 'tr')), [data, turns]);
    if (!data || (!data.droppedLeads?.length && !hasSides)) return null;

    const text = SIDES[side];
    const placeOf = (points: number) => clubs.findIndex((club) => club.points === points) + 1;
    const own = (turns ?? []).filter(({ teamId }) => isFenerbahce(teamId));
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
                                    <span className="block text-xs text-[var(--app-muted)]">{formatScore(match.lead, match.isHome)} {text.gap}, {formatScore(match.score, match.isHome)} bitti</span>
                                </span>
                                <span className="shrink-0 text-sm font-bold tabular-nums text-white">{match.points} puan</span>
                            </TeamButton>
                        </li>
                    )) : clubs.slice(0, showMore.expanded ? undefined : COLLAPSED_COUNT).map((club) => (
                        <li key={club.id} className={`${item} ${isFenerbahce(club.id) ? 'text-yellow-400' : 'text-white'}`}>
                            <TeamButton teamId={club.id} className={row}>
                                <span className="w-5 shrink-0 text-center text-sm font-normal tabular-nums text-slate-400">{placeOf(club.points)}</span>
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
        <section ref={sectionRef} className="page-section" aria-label={text.title}>
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-white">{text.title}</h3>
                <p className="shrink-0 text-base font-bold tabular-nums text-yellow-400">{tab === 'own' ? `${sumPoints(own)} puan` : `${placeOf(sumPoints(own))}. sıradayız`}</p>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">{text.notes[tab]}</p>
            {hasSides && (
                <div role="group" aria-label="Kaçan ve kurtarılan puanlar" className="mt-3 flex rounded-xl bg-white/5 p-1">
                    {(['lost', 'saved'] as const).map((id) => (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={side === id}
                            onClick={() => setSide(id)}
                            className={`min-h-10 flex-1 rounded-lg px-2 text-sm font-semibold transition-all ${side === id ? 'bg-[var(--app-wash-strong)] text-[var(--app-text)]' : 'text-slate-400 hover:text-white'}`}
                        >
                            {SIDES[id].button}
                        </button>
                    ))}
                </div>
            )}
            <SectionTabs label={`${text.title} listesi`} tabs={TABS} value={tab} onChange={setTab} renderTab={renderList} areaRef={sectionRef} passOn className="mt-3" />
        </section>
    );
};

export default DroppedPoints;
