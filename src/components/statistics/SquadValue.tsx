import { useEffect, useMemo, useRef, useState } from 'react';
import { useShowMore } from '../../hooks/useShowMore';
import { useSquadValues } from '../../hooks/useSquadValues';
import { fetchPlayerDirectory } from '../../services/api';
import { BACKEND_URL } from '../../services/api/base';
import type { Player } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { formatMarketValue, rankLeaguePlayers, summarizeSquadValue } from '../../utils/marketValue';
import { localizePlayerName } from '../../utils/playerDisplay';
import { describePosition } from '../../utils/playerPosition';
import { shortenList } from '../../utils/shortList';
import { isFenerbahce } from '../../utils/uefaTies';
import SectionTabs from '../SectionTabs';
import ShowMoreButton from '../ShowMoreButton';
import PlayerButton from '../player/PlayerButton';
import PlayerAvatar from './PlayerAvatar';

const COLLAPSED_COUNT = 3;
const EXPANDED_COUNT = 10;

type Tab = 'own' | 'league';

const TABS: Array<{ id: Tab; label: string }> = [
    { id: 'own', label: 'Fenerbahçe' },
    { id: 'league', label: 'Süper Lig' }
];

interface ValueRow {
    id: string;
    name: string;
    place: number;
    value: number;
    note: string | null;
    photo?: string | null;
    /** Another club's player; the crest stands in until there is a photo. */
    team?: { id: string; name: string };
}

/** What today's squad is worth, and the most valuable players of ours and of the league. */
const SquadValue = () => {
    const [directory, setDirectory] = useState<Player[]>([]);
    const [selectedTab, setSelectedTab] = useState<Tab>('own');
    const showMore = useShowMore();
    const values = useSquadValues();
    const sectionRef = useRef<HTMLElement>(null);

    useEffect(() => {
        let active = true;
        fetchPlayerDirectory().then((players) => active && setDirectory(players), () => undefined);
        return () => {
            active = false;
        };
    }, []);

    const { players, total } = summarizeSquadValue(directory);
    const leaguePlayers = useMemo(() => rankLeaguePlayers(values), [values]);
    if (players.length === 0) return null;

    const hasLeague = leaguePlayers.length > 0;
    const tab = hasLeague ? selectedTab : 'own';
    const listRows = (id: Tab): ValueRow[] => id === 'own'
        ? players.map((player) => ({
            id: String(player.id),
            name: player.name,
            place: players.findIndex(({ marketValue }) => marketValue === player.marketValue) + 1,
            value: player.marketValue!,
            note: describePosition(player),
            photo: player.photo
        }))
        : leaguePlayers.map(({ id, name, place, value, teamId, teamName }) => ({
            id,
            name,
            place,
            value,
            note: localizeTeamName(teamName),
            ...(isFenerbahce(teamId)
                ? { photo: directory.find((player) => String(player.id) === id)?.photo }
                : { photo: values?.photos?.[id] ? `${BACKEND_URL}/player-image/${id}` : null, team: { id: teamId, name: teamName } })
        }));

    const renderList = (id: Tab) => {
        const rows = listRows(id);
        return (
            <>
                <ul className="mt-1">
                    {shortenList(rows, { expanded: showMore.expanded, closedCount: COLLAPSED_COUNT, openCount: EXPANDED_COUNT, isOwn: (row) => !row.team }).map(({ row }) => (
                        <li key={row.id} className="border-b border-white/5 last:border-0">
                            <PlayerButton name={row.name} playerId={Number(row.id)} club={row.team && { teamId: row.team.id, photo: row.photo }} className="flex w-full items-center gap-3 py-3 text-left">
                                <span className="w-5 shrink-0 text-center text-sm font-normal tabular-nums text-slate-400">{row.place}</span>
                                <PlayerAvatar name={row.name} photo={row.photo} team={row.team} />
                                <span className="min-w-0 flex-1">
                                    <span className={`block truncate text-sm font-semibold ${id === 'league' && !row.team ? 'text-yellow-400' : 'text-white'}`}>{localizePlayerName(row.name)}</span>
                                    <span className="block truncate text-xs text-[var(--app-muted)]">{row.note}</span>
                                </span>
                                <span className={`shrink-0 text-sm font-bold tabular-nums ${id === 'league' && !row.team ? 'text-yellow-400' : 'text-white'}`}>{formatMarketValue(row.value)}</span>
                            </PlayerButton>
                        </li>
                    ))}
                </ul>
                {rows.length > COLLAPSED_COUNT && (
                    <ShowMoreButton {...showMore} />
                )}
            </>
        );
    };

    return (
        <section ref={sectionRef} className="page-section" aria-label="Kadro Değeri">
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-white">Kadro Değeri</h3>
                {tab === 'own' && <p className="shrink-0 text-base font-bold tabular-nums text-yellow-400">{formatMarketValue(total)}</p>}
            </div>
            <p className="mt-0.5 text-xs text-slate-400">{tab === 'own' ? 'Güncel kadro' : 'Ligin en değerli oyuncuları'}, SofaScore tahmini</p>
            {hasLeague ? (
                <SectionTabs label="Kadro değeri listesi" tabs={TABS} value={tab} onChange={setSelectedTab} renderTab={renderList} areaRef={sectionRef} passOn className="mt-3" />
            ) : renderList('own')}
        </section>
    );
};

export default SquadValue;
