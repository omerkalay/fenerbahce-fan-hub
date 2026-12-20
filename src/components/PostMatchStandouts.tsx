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
            className="w-full rounded-xl border border-white/10 bg-white/[0.04] p-3 text-left transition-colors hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400"
            aria-label="Maç sonu kadro ve puanları aç"
        >
            <span className="mb-2 flex items-center justify-between text-[11px] font-black text-slate-300">
                <span>{hasRatings ? 'Maç Sonu Puanları' : 'Gol ve Asistler'}</span>
                <span className="font-semibold text-slate-500">Kadro →</span>
            </span>
            <ul className="space-y-1">
                {standouts.map(({ player, rating, contribution }) => {
                    const label = formatRating(rating ?? undefined);
                    return (
                        <li key={`${player.jersey}-${player.name}`} className="flex items-center gap-2 text-[12px]">
                            <span className="w-6 text-center text-[10px] font-bold text-slate-500">{player.jersey}</span>
                            <span className="min-w-0 flex-1 truncate text-slate-100">{localizePlayerName(player.name)}</span>
                            <PlayerBadges contribution={contribution} />
                            {label && rating != null && (
                                <span className={`w-9 rounded px-1 py-[1px] text-center text-[10px] font-black ${ratingTone(rating)}`}>{label}</span>
                            )}
                        </li>
                    );
                })}
            </ul>
            {hasRatings && <span className="mt-2 block text-[10px] text-slate-500">Puanlar SofaScore</span>}
        </button>
    );
}
