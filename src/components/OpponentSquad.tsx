import { localizeTeamName } from '../utils/localize';
import { localizePlayerName } from '../utils/playerDisplay';
import type { OpponentLineup, OpponentScorer } from '../types';
import type { SquadPhotoMaps } from '../utils/squadPhotoLookup';
import MiniPitch from './match-lineups/MiniPitch';

interface OpponentSquadProps {
    lineup?: OpponentLineup | null;
    scorers?: OpponentScorer[] | null;
}

// There are no photos of opponents; the pitch shows shirt numbers.
const NO_PHOTOS: SquadPhotoMaps = { byName: {}, byAlias: {} };
const NO_SUBSTITUTIONS = new Map<string, string>();

const formatDate = (value: string | null) => {
    const date = new Date(value ?? '');
    return Number.isFinite(date.getTime())
        ? date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
        : '';
};

const Heading = ({ title, note }: { title: string; note: string }) => (
    <div className="flex items-baseline justify-between gap-3">
        <h3 className="shrink-0 text-[15px] font-bold text-[var(--app-text)]">{title}</h3>
        <span className="min-w-0 truncate text-xs font-medium text-[var(--app-muted)]">{note}</span>
    </div>
);

const Count = ({ value, unit, className }: { value: number; unit: string; className: string }) => (
    <span className={`shrink-0 text-right text-[13px] text-[var(--app-muted)] ${className}`}>
        <span className="text-base font-extrabold tabular-nums text-[var(--app-text)]">{value}</span> {unit}
    </span>
);

/** The next opponent's last eleven and its top three by goals and assists. */
const OpponentSquad = ({ lineup, scorers }: OpponentSquadProps) => {
    const hasLineup = Array.isArray(lineup?.starters) && lineup.starters.length === 11;
    const topScorers = Array.isArray(scorers) ? scorers : [];

    return (
        <>
            {lineup && hasLineup && (
                <div>
                    <Heading
                        title="Son 11’i"
                        note={[`${localizeTeamName(lineup.opponentName)} maçı`, formatDate(lineup.date)].filter(Boolean).join(', ')}
                    />
                    <div className="mt-3">
                        <MiniPitch lineup={lineup} isFenerbahceTeam={false} photoMaps={NO_PHOTOS} subOutByPlayer={NO_SUBSTITUTIONS} />
                    </div>
                </div>
            )}
            {topScorers.length > 0 && (
                <div>
                    <Heading title="Gol yükü" note="Bu sezon ligde" />
                    <ul className="mt-1">
                        {topScorers.map((player) => (
                            <li key={player.name} className="flex items-center gap-3 border-b border-[var(--app-border)] py-2.5 last:border-0">
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--app-text)]">{localizePlayerName(player.name)}</span>
                                <Count value={player.goals} unit="gol" className="w-12" />
                                <Count value={player.assists} unit="asist" className="w-14" />
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </>
    );
};

export default OpponentSquad;
