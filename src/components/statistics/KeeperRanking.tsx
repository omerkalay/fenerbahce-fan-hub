import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useLeagueKeepers } from '../../hooks/useLeagueKeepers';
import { useRankingPhotos } from '../../hooks/useRankingPhotos';
import { fetchPlayerDirectory } from '../../services/api';
import type { LeagueKeeper, Player } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { localizePlayerName } from '../../utils/playerDisplay';
import { findByPlayerName } from '../../utils/playerIdentity';
import { isFenerbahce } from '../../utils/uefaTies';
import PlayerButton from '../player/PlayerButton';
import PlayerAvatar from './PlayerAvatar';

const COLLAPSED_COUNT = 3;
const EXPANDED_COUNT = 10;
const ROW_CLASS = 'flex w-full items-center gap-3 py-3 text-left';

const KeeperRow = ({ keeper, place, photo }: { keeper: LeagueKeeper; place: number; photo?: string | null }) => {
    const own = isFenerbahce(keeper.teamId);
    const rate = keeper.saves / (keeper.saves + keeper.conceded) * 100;
    const row = (
        <>
            <span className="w-5 shrink-0 text-center text-sm font-medium tabular-nums text-slate-400">{place}</span>
            <PlayerAvatar name={keeper.name} photo={photo} team={own ? undefined : { id: keeper.teamId, name: keeper.teamName }} />
            <span className="min-w-0 flex-1">
                <span className={`flex items-baseline justify-between gap-2 ${own ? 'text-yellow-400' : 'text-white'}`}>
                    <span className="truncate text-sm font-semibold">{localizePlayerName(keeper.name)}</span>
                    <span className="shrink-0 text-base font-bold tabular-nums">%{Math.round(rate)}</span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[var(--app-wash-strong)]" aria-hidden="true">
                    <span className={`block h-full rounded-full ${own ? 'bg-yellow-400' : 'bg-slate-400'}`} style={{ width: `${rate}%` }} />
                </span>
                <span className="mt-1.5 block truncate text-xs text-[var(--app-muted)]">{localizeTeamName(keeper.teamName)}, {keeper.saves} kurtarış, {keeper.conceded} gol yedi</span>
            </span>
        </>
    );
    return (
        <li className="border-b border-white/5 last:border-0">
            {own ? <PlayerButton name={keeper.name} className={ROW_CLASS}>{row}</PlayerButton> : <div className={ROW_CLASS}>{row}</div>}
        </li>
    );
};

/** The league's keepers by the share of shots on target they saved. Fenerbahçe's own is always listed. */
const KeeperRanking = () => {
    const keepers = useLeagueKeepers();
    const findPhoto = useRankingPhotos();
    const [expanded, setExpanded] = useState(false);
    const [directory, setDirectory] = useState<Player[]>([]);

    useEffect(() => {
        let active = true;
        fetchPlayerDirectory().then((players) => active && setDirectory(players), () => undefined);
        return () => {
            active = false;
        };
    }, []);

    if (keepers.length === 0) return null;

    const count = expanded ? EXPANDED_COUNT : COLLAPSED_COUNT;
    return (
        <section className="page-section" aria-label="Kaleciler">
            <h3 className="text-base font-bold text-white">Kaleciler</h3>
            <p className="mt-0.5 text-xs text-slate-500">Süper Lig, kaleyi bulan şutların kaçını kurtardı</p>
            <ul className="mt-1">
                {keepers.map((keeper, index) => (index < count || isFenerbahce(keeper.teamId))
                    && (
                        <KeeperRow
                            key={keeper.id}
                            keeper={keeper}
                            place={index + 1}
                            photo={isFenerbahce(keeper.teamId) ? findByPlayerName(directory, keeper.name)?.photo : findPhoto(keeper.id)}
                        />
                    ))}
            </ul>
            {keepers.length > COLLAPSED_COUNT && (
                <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-white/5 text-xs text-slate-400 transition-colors hover:text-slate-300"
                >
                    <span>{expanded ? 'Daha Az' : 'Daha Fazla'}</span>
                    <ChevronDown size={14} className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
                </button>
            )}
        </section>
    );
};

export default KeeperRanking;
