import { localizePlayerName } from '../utils/playerDisplay';
import { formatRating, listPostMatchStandouts, ratingTone } from '../utils/lineupContributions';
import { normalizeMatchLineups } from '../utils/lineupData';
import PlayerBadges from './match-lineups/PlayerBadges';
import type { LiveMatchData } from '../types';

interface PostMatchStandoutsProps {
    liveMatchData: LiveMatchData;
    fenerbahceSide: 'home' | 'away';
    onOpen: () => void;
}

/** After full time: Fenerbahçe's best rated players with their goals and assists. */
export default function PostMatchStandouts({ liveMatchData, fenerbahceSide, onOpen }: PostMatchStandoutsProps) {
    const lineup = normalizeMatchLineups(liveMatchData.lineups)[fenerbahceSide];
    const standouts = listPostMatchStandouts(lineup, liveMatchData.events);
    if (standouts.length === 0) return null;
    const hasRatings = standouts.some((entry) => entry.rating != null);

    return (
        <button
            type="button"
            onClick={onOpen}
            className="w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400"
            aria-label="Maç sonu kadro ve puanları aç"
        >
            <span className="flex items-center justify-between pb-2 text-sm font-bold text-white">
                <span>{hasRatings ? 'Maç Sonu Puanları' : 'Gol ve Asistler'}</span>
                {hasRatings && <span className="text-xs font-medium text-slate-500">SofaScore</span>}
            </span>
            <ul className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
                {standouts.map(({ player, rating, contribution }) => {
                    const label = formatRating(rating ?? undefined);
                    return (
                        <li key={`${player.jersey}-${player.name}`} className="flex items-center gap-2 py-2.5 text-sm">
                            <span className="w-6 text-xs font-semibold tabular-nums text-slate-500">{player.jersey}</span>
                            <span className="min-w-0 flex-1 truncate text-slate-100">{localizePlayerName(player.name)}</span>
                            <PlayerBadges contribution={contribution} />
                            {label && rating != null && (
                                <span className={`w-10 rounded-md px-1 py-0.5 text-center text-xs font-black ${ratingTone(rating)}`}>{label}</span>
                            )}
                        </li>
                    );
                })}
            </ul>
        </button>
    );
}
