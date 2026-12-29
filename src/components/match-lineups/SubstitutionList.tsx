import PlayerButton from '../player/PlayerButton';
import { localizePlayerName } from '../../utils/playerDisplay';
import { normalizeLookupKey } from '../../utils/squadPhotoLookup';
import { contributionFor, type PlayerContribution } from '../../utils/lineupContributions';
import { formatSoccerMinute } from './formation-engine';
import PlayerBadges from './PlayerBadges';
import RatingChip from './RatingChip';
import SubArrow from './SubArrow';
import type { LineupPlayer, LineupSubstitution } from '../../types';

interface SubstitutionListProps {
    substitutions: LineupSubstitution[];
    /** Starters and bench, for the ratings beside the names. */
    players?: LineupPlayer[];
    contributions?: Map<string, PlayerContribution>;
    /** ESPN id of the club, whose players open their page or card; left out for past squads. */
    clubId?: string | number | null;
}

export default function SubstitutionList({ substitutions, players = [], contributions, clubId }: SubstitutionListProps) {
    if (substitutions.length === 0) return null;

    const ratings = new Map(players.map((player) => [normalizeLookupKey(player.name), player.rating]));
    const renderPlayer = (name: string, direction: 'in' | 'out') => (
        <div className="flex min-w-0 items-center gap-2">
            <SubArrow direction={direction} />
            <span className="sr-only">{direction === 'in' ? 'Giren' : 'Çıkan'}</span>
            <PlayerButton
                name={name}
                club={{ teamId: clubId }}
                className={`min-w-0 truncate ${direction === 'in' ? 'text-sm font-semibold text-white' : 'text-[13px] font-medium text-slate-400'}`}
            >
                {localizePlayerName(name)}
            </PlayerButton>
            <PlayerBadges contribution={contributions ? contributionFor(contributions, { name }) : null} className="shrink-0" />
            <RatingChip rating={ratings.get(normalizeLookupKey(name))} className="ml-auto w-9 py-0.5 text-xs" />
        </div>
    );

    return (
        <div className="mt-5">
            <p className="text-sm font-bold text-white">Değişiklikler</p>
            <div>
                {substitutions.map((sub, index) => (
                    <div key={index} className="flex items-center gap-3 border-b border-white/[0.06] py-3 last:border-b-0">
                        <span className="w-9 shrink-0 text-[13px] font-semibold text-slate-400 tabular-nums">
                            {formatSoccerMinute(sub.minute)}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1.5">
                            {sub.playerIn && renderPlayer(sub.playerIn, 'in')}
                            {sub.playerOut && renderPlayer(sub.playerOut, 'out')}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
