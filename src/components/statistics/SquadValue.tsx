import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useSquadValues } from '../../hooks/useSquadValues';
import { fetchPlayerDirectory } from '../../services/api';
import { BACKEND_URL } from '../../services/api/base';
import type { Player } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { formatMarketValue, rankLeaguePlayers, summarizeSquadValue } from '../../utils/marketValue';
import { localizePlayerName } from '../../utils/playerDisplay';
import { describePosition } from '../../utils/playerPosition';
import { isFenerbahce } from '../../utils/uefaTies';
import PlayerButton from '../player/PlayerButton';
import PlayerAvatar from './PlayerAvatar';

const COLLAPSED_COUNT = 3;
const EXPANDED_COUNT = 10;

type Tab = 'own' | 'league';

const TABS: Array<{ key: Tab; label: string }> = [
    { key: 'own', label: 'Fenerbahçe' },
    { key: 'league', label: 'Süper Lig' }
];

interface ValueRow {
    id: string;
    name: string;
    place: number;
    value: number;
    note: string | null;
    photo?: string | null;
    /** Another club's player: no page to open, and the crest until there is a photo. */
    team?: { id: string; name: string };
}

/** What today's squad is worth, and the most valuable players of ours and of the league. */
const SquadValue = () => {
    const [directory, setDirectory] = useState<Player[]>([]);
    const [selectedTab, setSelectedTab] = useState<Tab>('own');
    const [expanded, setExpanded] = useState(false);
    const values = useSquadValues();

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
    const rows: ValueRow[] = tab === 'own'
        ? players.map((player, index) => ({
            id: String(player.id),
            name: player.name,
            place: index + 1,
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
    const count = expanded ? EXPANDED_COUNT : COLLAPSED_COUNT;
    const firstOwn = rows.findIndex((row) => !row.team);

    return (
        <section className="page-section" aria-label="Kadro Değeri">
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-white">Kadro Değeri</h3>
                {tab === 'own' && <p className="shrink-0 text-base font-bold tabular-nums text-yellow-400">{formatMarketValue(total)}</p>}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">{tab === 'own' ? 'Güncel kadro' : 'Ligin en değerli oyuncuları'}, SofaScore tahmini</p>
            {hasLeague && (
                <div className="mt-3 flex gap-5 border-b border-white/5">
                    {TABS.map(({ key, label }) => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={tab === key}
                            onClick={() => setSelectedTab(key)}
                            className={`tap-area relative whitespace-nowrap pb-2 text-xs font-medium tracking-wide transition-all duration-200 ${tab === key
                                ? 'text-yellow-300'
                                : 'text-slate-500 hover:text-slate-400'}`}
                        >
                            {label}
                            {tab === key && <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-yellow-400" />}
                        </button>
                    ))}
                </div>
            )}
            <ul className="mt-1">
                {rows.map((row, index) => (index < count || index === firstOwn) && (
                    <li key={row.id} className="border-b border-white/5 last:border-0">
                        <PlayerButton name={row.name} playerId={Number(row.id)} enabled={!row.team} className="flex w-full items-center gap-3 py-3 text-left">
                            <span className="w-5 shrink-0 text-center text-sm font-medium tabular-nums text-slate-400">{row.place}</span>
                            <PlayerAvatar name={row.name} photo={row.photo} team={row.team} />
                            <span className="min-w-0 flex-1">
                                <span className={`block truncate text-sm font-semibold ${tab === 'league' && !row.team ? 'text-yellow-400' : 'text-white'}`}>{localizePlayerName(row.name)}</span>
                                <span className="block truncate text-xs text-[var(--app-muted)]">{row.note}</span>
                            </span>
                            <span className={`shrink-0 text-sm font-bold tabular-nums ${tab === 'league' && !row.team ? 'text-yellow-400' : 'text-white'}`}>{formatMarketValue(row.value)}</span>
                        </PlayerButton>
                    </li>
                ))}
            </ul>
            {rows.length > COLLAPSED_COUNT && (
                <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    aria-expanded={expanded}
                    className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-white/5 text-xs text-slate-400 transition-colors hover:text-slate-300"
                >
                    <span>{expanded ? 'Daha Az' : 'Daha Fazla'}</span>
                    <ChevronDown size={14} className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                </button>
            )}
        </section>
    );
};

export default SquadValue;
