import { PITCH_SVG } from '../../data/formations';
import PlayerButton from '../player/PlayerButton';
import PlayerImage from '../PlayerImage';
import { localizePlayerName } from '../../utils/playerDisplay';
import { findPlayerPhoto, normalizeLookupKey } from '../../utils/squadPhotoLookup';
import type { SquadPhotoMaps } from '../../utils/squadPhotoLookup';
import type { TeamLineup } from '../../types';
import { buildRows } from './formation-engine';
import PlayerBadges from './PlayerBadges';
import { contributionFor, formatRating, ratingTone, type PlayerContribution } from '../../utils/lineupContributions';

export interface MiniPitchProps {
    lineup: TeamLineup;
    isFenerbahceTeam: boolean;
    photoMaps: SquadPhotoMaps;
    subOutByPlayer: Map<string, string>;
    contributions?: Map<string, PlayerContribution>;
}

export default function MiniPitch({
    lineup,
    isFenerbahceTeam,
    photoMaps,
    subOutByPlayer,
    contributions
}: MiniPitchProps) {
    const { rows, confident, renderedFormation } = buildRows(
        lineup.formation,
        lineup.starters,
        lineup.formationSource
    );
    const formationLabel = lineup.formationSource === 'inferred'
        ? `${renderedFormation || 'Diziliş'} · Tahmini`
        : lineup.formationSource === 'manual'
            ? `${renderedFormation || 'Diziliş'} · Manuel`
            : renderedFormation;

    return (
        <div className="lineup-mini-pitch relative mx-auto aspect-[68/105] w-full max-w-[560px] overflow-hidden rounded-xl border border-white/10 bg-[#14532d] shadow-inner shadow-black/25">
            <img src={PITCH_SVG} alt="" className="absolute inset-0 h-full w-full object-cover opacity-95" />
            {confident && formationLabel && (
                <span className="lineup-formation-badge absolute top-2 left-1/2 z-10 -translate-x-1/2 rounded-md border border-white/15 bg-slate-950/70 px-2.5 py-0.5 text-[10px] font-bold text-slate-100 shadow-sm backdrop-blur-sm">
                    {formationLabel}
                </span>
            )}
            <div className="absolute inset-0">
                {rows.map((row, rowIndex) => (
                    row.slots.map((slot, slotIndex) => {
                        const { player, x } = slot;
                        const photoUrl = isFenerbahceTeam ? findPlayerPhoto(player.name, photoMaps) : null;
                        const subOutMinute = subOutByPlayer.get(normalizeLookupKey(player.name));
                        const displayName = localizePlayerName(player.name);
                        const shortName = displayName.split(' ').pop() || displayName;
                        const rating = formatRating(player.rating);
                        const contribution = contributions ? contributionFor(contributions, player) : null;
                        return (
                            <div
                                key={`${rowIndex}-${slotIndex}`}
                                className="absolute -translate-x-1/2 -translate-y-1/2"
                                style={{ top: `${row.y}%`, left: `${x}%` }}
                            >
                                <PlayerButton name={player.name} enabled={isFenerbahceTeam} className="flex flex-col items-center">
                                    <span className="relative block">
                                        <span className="lineup-player-avatar flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-white/35 bg-slate-950 text-[10px] font-bold text-white shadow-[0_8px_18px_rgba(0,0,0,0.35)] sm:h-10 sm:w-10 sm:text-xs">
                                            <PlayerImage
                                                src={photoUrl}
                                                alt={displayName}
                                                className="h-full w-full object-cover"
                                                loading="lazy"
                                                fallback={
                                                player.jersey || displayName.slice(0, 1).toUpperCase()
                                                }
                                            />
                                        </span>
                                        {rating && (
                                            <span className={`lineup-rating-badge absolute -left-3 -top-2 rounded px-1 py-[1px] text-[9px] font-black shadow-lg ${ratingTone(player.rating!)}`} aria-label={`Puan ${rating}`}>
                                                {rating}
                                            </span>
                                        )}
                                        {subOutMinute && (
                                            <span className="lineup-sub-out-badge absolute -right-3 -top-2 inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-slate-950/95 px-1 py-[2px] text-[8px] font-semibold text-rose-300 shadow-lg">
                                                <svg viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                                    <path d="M14 5H5" />
                                                    <path d="m8 2-3 3 3 3" />
                                                </svg>
                                                <span>{subOutMinute}</span>
                                            </span>
                                        )}
                                    </span>
                                    <span className="lineup-player-name mt-1 max-w-[74px] truncate rounded-md border border-white/10 bg-slate-950/70 px-1.5 py-0.5 text-center text-[8px] font-medium text-white shadow-sm backdrop-blur-sm sm:max-w-[82px] sm:text-[9px]">
                                        {shortName}
                                    </span>
                                    <PlayerBadges contribution={contribution} className="mt-0.5 rounded-md bg-slate-950/70 px-1 py-[1px]" />
                                </PlayerButton>
                            </div>
                        );
                    })
                ))}
            </div>
        </div>
    );
}
