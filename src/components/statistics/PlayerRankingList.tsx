import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { fetchPlayerDirectory } from '../../services/api';
import type { Player } from '../../types';
import { localizePlayerName } from '../../utils/playerDisplay';
import { findByPlayerName } from '../../utils/playerIdentity';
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
    /** Set when level players share a place. */
    place?: number;
    /** Another club's player: no page to open, and the crest until there is a photo. */
    other?: { teamId: string; teamName: string; photo: string | null };
}

interface PlayerRankingListProps {
    /** Already sorted, best first. */
    rows: PlayerRankingRow[];
    seasonStartYear?: number;
    /** Rows of a whole competition: ours are yellow, and our first one is always listed. */
    mixed?: boolean;
}

/** The first three players of a ranking, with up to ten behind "Daha Fazla". */
const PlayerRankingList = ({ rows, seasonStartYear, mixed = false }: PlayerRankingListProps) => {
    const [expanded, setExpanded] = useState(false);
    const [directory, setDirectory] = useState<Player[]>([]);

    useEffect(() => {
        let active = true;
        // Without the squad the rows keep initials in place of photos.
        fetchPlayerDirectory().then((entries) => active && setDirectory(entries), () => undefined);
        return () => {
            active = false;
        };
    }, []);

    const count = expanded ? EXPANDED_COUNT : COLLAPSED_COUNT;
    const firstOwn = mixed ? rows.findIndex((row) => !row.other) : -1;

    return (
        <>
            <div>
                {rows.map((row, index) => {
                    if (index >= count && index !== firstOwn) return null;
                    const known = row.other ? null : findByPlayerName(directory, row.name);
                    const name = known?.name ?? localizePlayerName(row.name);
                    return (
                        <PlayerButton key={row.key} name={row.name} enabled={!row.other} seasonStartYear={seasonStartYear} className="flex w-full items-center gap-3 border-b border-white/5 py-2.5 last:border-0">
                            <span className="w-5 shrink-0 text-center text-sm font-medium tabular-nums text-slate-400">{row.place ?? index + 1}</span>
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
                <button
                    onClick={() => setExpanded((value) => !value)}
                    className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-white/5 text-xs text-slate-400 transition-colors hover:text-slate-300"
                >
                    <span>{expanded ? 'Daha Az' : 'Daha Fazla'}</span>
                    <ChevronDown size={14} className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                </button>
            )}
        </>
    );
};

export default PlayerRankingList;
