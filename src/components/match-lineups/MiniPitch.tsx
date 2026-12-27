import { PITCH_SVG } from '../../data/formations';
import PlayerButton from '../player/PlayerButton';
import PlayerImage from '../PlayerImage';
import { localizePlayerName } from '../../utils/playerDisplay';
import { findPlayerPhoto, normalizeLookupKey } from '../../utils/squadPhotoLookup';
import type { SquadPhotoMaps } from '../../utils/squadPhotoLookup';
import type { TeamLineup } from '../../types';
import { buildRows } from './formation-engine';
import PlayerBadges from './PlayerBadges';
import RatingChip from './RatingChip';
import SubArrow from './SubArrow';
import { contributionFor, type PlayerContribution } from '../../utils/lineupContributions';

export interface MiniPitchProps {
    lineup: Pick<TeamLineup, 'formation' | 'formationSource' | 'starters'>;
    isFenerbahceTeam: boolean;
    photoMaps: SquadPhotoMaps;
    subOutByPlayer: Map<string, string>;
    contributions?: Map<string, PlayerContribution>;
    /** Starters who were not in the last match's eleven. */
    newcomers?: string[];
}

export default function MiniPitch({
    lineup,
    isFenerbahceTeam,
    photoMaps,
    subOutByPlayer,
    contributions,
    newcomers = []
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
                                        <RatingChip rating={player.rating} className="lineup-rating-badge absolute -right-4 -top-1.5 px-1 py-[1px] text-[10px] shadow-lg" />
                                        {!subOutMinute && newcomers.includes(player.name) && (
                                            <span className="absolute -bottom-0.5 -right-1 rounded-full ring-2 ring-slate-950">
                                                <SubArrow direction="in" />
                                                <span className="sr-only">İlk 11’e girdi</span>
                                            </span>
                                        )}
                                        {subOutMinute && (
                                            <span className="lineup-sub-out-badge absolute -bottom-0.5 -right-4 inline-flex items-center gap-0.5 rounded-full bg-slate-950/90 py-[1px] pl-[1px] pr-1 text-[9px] font-semibold text-white tabular-nums shadow-lg">
                                                <SubArrow direction="out" className="h-3 w-3" />
                                                <span className="sr-only">Çıktı</span>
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
