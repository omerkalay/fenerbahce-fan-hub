import { ArrowDown, ArrowUp } from 'lucide-react';
import type { RivalScoresState } from '../hooks/useRivalScores';
import TeamButton from './clubs/TeamButton';
import { useTheme } from '../contexts/themeContextDef';
import type { LiveLeagueMatch } from '../types';
import { localizeTeamName } from '../utils/localize';
import { resolveTeamCrest } from '../theme/teamCrest';

interface RivalScoresProps extends Omit<RivalScoresState, 'today'> {
    onOpenTable: () => void;
}

const Crest = ({ logo, teamName }: { logo: string | null; teamName: string }) => {
    const { theme } = useTheme();
    const src = resolveTeamCrest({ theme, defaultSrc: logo, teamName });
    return (
        <span className="h-6 w-6 shrink-0 max-[359px]:h-5 max-[359px]:w-5 large:h-5 large:w-5">
            {src && (
                <img
                    src={src}
                    alt=""
                    className="h-full w-full object-contain"
                    onError={(event) => { event.currentTarget.style.display = 'none'; }}
                />
            )}
        </span>
    );
};

const ScoreRow = ({ match }: { match: LiveLeagueMatch }) => {
    const live = match.state === 'live';
    return (
        <li className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_3rem] items-center gap-x-2 border-b border-white/5 py-2.5 text-sm max-[359px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_2.25rem] max-[359px]:gap-x-1 max-[359px]:text-xs large:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_2rem] large:gap-x-1 large:text-[0.8125rem] large:max-[389px]:text-xs">
            <TeamButton teamId={match.home.id} className="flex min-w-0 items-center justify-end gap-2 max-[359px]:gap-1 large:gap-1">
                <span className="truncate text-right font-semibold text-white">{localizeTeamName(match.home.shortName)}</span>
                <Crest logo={match.homeLogo} teamName={match.home.name} />
            </TeamButton>
            <span className="min-w-8 text-center font-semibold tabular-nums text-white">{match.homeGoals} - {match.awayGoals}</span>
            <TeamButton teamId={match.away.id} className="flex min-w-0 items-center gap-2 max-[359px]:gap-1 large:gap-1">
                <Crest logo={match.awayLogo} teamName={match.away.name} />
                <span className="truncate font-semibold text-white">{localizeTeamName(match.away.shortName)}</span>
            </TeamButton>
            <span className={`text-right text-xs tabular-nums ${live ? 'text-yellow-400' : 'text-slate-400'}`}>
                {live ? match.clock : 'Bitti'}
            </span>
        </li>
    );
};

/** One line per rival match on Pano, and what the scores do to our place. Gone when nobody plays. */
const RivalScores = ({ matches, place, onOpenTable }: RivalScoresProps) => {
    if (matches.length === 0) return null;
    const live = matches.some((match) => match.state === 'live');

    return (
        <section className="page-section" aria-label="Rakiplerin maçları">
            <h3 className="flex items-center gap-2 text-base font-bold text-white">
                Rakipler
                {live && <span className="h-1 w-1 rounded-full bg-yellow-400 motion-safe:animate-live-dot" aria-hidden="true" />}
            </h3>
            <ul className="mt-1" aria-live="polite">
                {matches.map((match) => <ScoreRow key={match.id} match={match} />)}
            </ul>
            {place && (
                <button
                    type="button"
                    onClick={onOpenTable}
                    aria-label={`${place.place}. ${place.gap}. Puan durumunu aç`}
                    className="mt-3 flex w-full items-start gap-2.5 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400"
                >
                    {place.direction === 'up' && <ArrowUp className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />}
                    {place.direction === 'down' && <ArrowDown className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />}
                    <span className="min-w-0">
                        <span className="block text-sm font-semibold text-white">{place.place}</span>
                        <span className="mt-0.5 block text-xs text-slate-400">{place.gap}</span>
                    </span>
                </button>
            )}
        </section>
    );
};

export default RivalScores;
