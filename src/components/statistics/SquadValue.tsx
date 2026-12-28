import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { fetchPlayerDirectory } from '../../services/api';
import type { Player } from '../../types';
import { formatMarketValue, summarizeSquadValue } from '../../utils/marketValue';
import { localizePlayerName } from '../../utils/playerDisplay';
import { describePosition } from '../../utils/playerPosition';
import PlayerButton from '../player/PlayerButton';
import PlayerAvatar from './PlayerAvatar';

const COLLAPSED_COUNT = 3;
const EXPANDED_COUNT = 10;

/** What today's squad is worth and its most valuable players. */
const SquadValue = () => {
    const [directory, setDirectory] = useState<Player[]>([]);
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
        let active = true;
        fetchPlayerDirectory().then((players) => active && setDirectory(players), () => undefined);
        return () => {
            active = false;
        };
    }, []);

    const { players, total } = summarizeSquadValue(directory);
    if (players.length === 0) return null;

    return (
        <section className="page-section" aria-label="Kadro Değeri">
            <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-white">Kadro Değeri</h3>
                <p className="shrink-0 text-base font-bold tabular-nums text-yellow-400">{formatMarketValue(total)}</p>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">Güncel kadro, SofaScore tahmini</p>
            <ul className="mt-1">
                {players.slice(0, expanded ? EXPANDED_COUNT : COLLAPSED_COUNT).map((player, index) => (
                    <li key={player.id} className="border-b border-white/5 last:border-0">
                        <PlayerButton name={player.name} playerId={player.id} className="flex w-full items-center gap-3 py-3 text-left">
                            <span className="w-5 shrink-0 text-center text-sm font-medium tabular-nums text-slate-400">{index + 1}</span>
                            <PlayerAvatar name={player.name} photo={player.photo} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-white">{localizePlayerName(player.name)}</span>
                                <span className="block truncate text-xs text-[var(--app-muted)]">{describePosition(player)}</span>
                            </span>
                            <span className="shrink-0 text-sm font-bold tabular-nums text-white">{formatMarketValue(player.marketValue!)}</span>
                        </PlayerButton>
                    </li>
                ))}
            </ul>
            {players.length > COLLAPSED_COUNT && (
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
