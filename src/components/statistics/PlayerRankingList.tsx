import { useEffect, useState } from 'react';
import { fetchPlayerDirectory } from '../../services/api';
import type { ShowMore } from '../../hooks/useShowMore';
import type { Player } from '../../types';
import { localizePlayerName } from '../../utils/playerDisplay';
import { findByPlayerName } from '../../utils/playerIdentity';
import { shortenList } from '../../utils/shortList';
import ShowMoreButton from '../ShowMoreButton';
import PlayerButton from '../player/PlayerButton';
import PlayerAvatar from './PlayerAvatar';

const COLLAPSED_COUNT = 3;
const EXPANDED_COUNT = 10;

export interface PlayerRankingRow {
    key: string;
    name: string;
    value: number;
    /** Small text under the name. */
    note?: string;
    /** Level players share a place; counted here when it is not given. */
    place?: number;
    /** Another club's player, with an ESPN id as the key; the crest stands in until there is a photo. */
    other?: { teamId: string; teamName: string; photo: string | null };
}

interface PlayerRankingListProps {
    /** Already sorted, best first. */
    rows: PlayerRankingRow[];
    showMore: ShowMore;
    seasonStartYear?: number;
    /** Rows of a whole competition: ours are yellow, and our first one is always in the open list. */
    mixed?: boolean;
}

/** The first three players of a ranking, with up to ten behind "Daha Fazla". */
const PlayerRankingList = ({ rows, showMore, seasonStartYear, mixed = false }: PlayerRankingListProps) => {
    const [directory, setDirectory] = useState<Player[]>([]);

    useEffect(() => {
        let active = true;
        // Without the squad the rows keep initials in place of photos.
        fetchPlayerDirectory().then((entries) => active && setDirectory(entries), () => undefined);
        return () => {
            active = false;
        };
    }, []);


    return (
        <>
            <div>
                {shortenList(rows, { expanded: showMore.expanded, closedCount: COLLAPSED_COUNT, openCount: EXPANDED_COUNT, isOwn: (row) => mixed && !row.other }).map(({ row }) => {
                    const known = row.other ? null : findByPlayerName(directory, row.name);
                    const name = known?.name ?? localizePlayerName(row.name);
                    return (
                        <PlayerButton key={row.key} name={row.name} club={row.other && { teamId: row.other.teamId, playerId: row.key, photo: row.other.photo }} seasonStartYear={seasonStartYear} className="flex w-full items-center gap-3 border-b border-white/5 py-2.5 last:border-0">
                            <span className="w-5 shrink-0 text-center text-sm font-normal tabular-nums text-slate-400">{row.place ?? rows.findIndex(({ value }) => value === row.value) + 1}</span>
                            <PlayerAvatar name={name} photo={row.other ? row.other.photo : known?.photo} team={row.other && { id: row.other.teamId, name: row.other.teamName }} />
                            <span className="min-w-0 flex-1">
                                <span className={`block truncate text-sm font-semibold ${mixed && !row.other ? 'text-yellow-400' : 'text-white'}`}>{name}</span>
                                {row.note && <span className="block truncate text-xs text-slate-400">{row.note}</span>}
                            </span>
                            <span className={`shrink-0 text-base font-bold tabular-nums ${row.other ? 'text-white' : 'text-yellow-400'}`}>{row.value}</span>
                        </PlayerButton>
                    );
                })}
            </div>

            {rows.length > COLLAPSED_COUNT && (
                <ShowMoreButton {...showMore} />
            )}
        </>
    );
};

export default PlayerRankingList;
