import { useLeagueMatches } from '../hooks/useLeagueMatches';
import { rankLeaguePlaces, type LeaguePlace } from '../utils/leaguePlaces';

const SHOWN_PLACES = 3;

/** "Rakip" means the opponent itself in this window, so the shots it allows need another name here. */
const LABELS: Record<string, string> = { shotsAgainst: 'Kalesine şut' };

const Places = ({ title, places }: { title: string; places: LeaguePlace[] }) => (
    <div className="min-w-0">
        <p className="text-xs text-[var(--app-muted)]">{title}</p>
        <ul className="mt-1" aria-label={title}>
            {places.map(({ id, label, place }) => (
                <li key={id} className="flex items-baseline justify-between gap-2 border-b border-[var(--app-border)] py-2 text-[13px] last:border-0">
                    <span className="truncate text-[var(--app-text-soft)]">{LABELS[id] ?? label}</span>
                    <b className="shrink-0 tabular-nums text-[var(--app-text)]">{place}. sıra</b>
                </li>
            ))}
        </ul>
    </div>
);

/** The statistics in which the next opponent stands highest and lowest in the league, set apart from the comparison with our squad above. */
const OpponentLeaguePlaces = ({ opponentId, opponentName }: { opponentId?: string | null; opponentName: string }) => {
    const data = useLeagueMatches();
    const places = opponentId ? rankLeaguePlaces(data?.totals, opponentId) : [];
    if (places.length === 0) return null;

    return (
        <section aria-label="Ligde kaçıncı?" className="border-t border-white/20 pt-6">
            <h3 className="text-[15px] font-bold text-[var(--app-text)]">{opponentName} ligde kaçıncı?</h3>
            <div className="mt-2 grid grid-cols-2 gap-5">
                <Places title="En iyi olduğu" places={places.slice(0, SHOWN_PLACES)} />
                <Places title="En geride olduğu" places={places.slice(-SHOWN_PLACES).reverse()} />
            </div>
        </section>
    );
};

export default OpponentLeaguePlaces;
