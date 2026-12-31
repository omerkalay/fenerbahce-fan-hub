import { Award } from 'lucide-react';
import PlayerButton from './player/PlayerButton';
import { localizePlayerName } from '../utils/playerDisplay';

export interface MatchAboutProps {
    kickoffAt: Date;
    timeValid: boolean;
    competition: string;
    /** The player the fans voted for; the competition takes the corner without one. */
    fanPick?: string | null;
    seasonStartYear?: number;
}

/** The two corners over the score, as on the match card of Pano. */
const MatchAbout = ({ kickoffAt, timeValid, competition, fanPick, seasonStartYear }: MatchAboutProps) => (
    <div className="mb-3 flex items-start justify-between gap-3 text-xs leading-[1.125rem] text-slate-400">
        {fanPick ? (
            <div className="flex min-w-0 items-center gap-2">
                <Award className="h-5 w-5 shrink-0 text-yellow-400" aria-hidden="true" />
                <div className="min-w-0">
                    <p>Taraftarın seçimi</p>
                    <PlayerButton name={fanPick} seasonStartYear={seasonStartYear} className="block max-w-full truncate font-semibold text-white">{localizePlayerName(fanPick)}</PlayerButton>
                </div>
            </div>
        ) : <p className="min-w-0 font-semibold text-white">{competition}</p>}
        <p className="shrink-0 text-right">
            {kickoffAt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}
            {timeValid && <span className="block">{kickoffAt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span>}
        </p>
    </div>
);

export default MatchAbout;
