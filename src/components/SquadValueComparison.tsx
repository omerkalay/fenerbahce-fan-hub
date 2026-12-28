import { useSquadValues } from '../hooks/useSquadValues';
import type { ClubSquadValue } from '../types';
import { formatMarketValue } from '../utils/marketValue';
import { localizePlayerName } from '../utils/playerDisplay';
import { FENERBAHCE_ESPN_ID } from '../utils/uefaTies';

const SHOWN_PLAYERS = 3;

const formatShort = (euros: number) => formatMarketValue(euros).replace('milyon', 'mn');

const PlayerValues = ({ club, label }: { club: ClubSquadValue; label: string }) => (
    <ul className="min-w-0" aria-label={label}>
        {(club.players ?? []).slice(0, SHOWN_PLAYERS).map(({ id, name, value }) => (
            <li key={id} className="flex items-baseline justify-between gap-2 border-b border-[var(--app-border)] py-2 text-[13px] last:border-0">
                <span className="truncate text-[var(--app-text-soft)]">{localizePlayerName(name).split(' ').slice(-1)[0]}</span>
                <b className="shrink-0 tabular-nums text-[var(--app-text)]">{formatShort(value)}</b>
            </li>
        ))}
    </ul>
);

/** What the opponent's squad and ours are worth, in the order of the clubs above. */
const SquadValueComparison = ({ opponentId }: { opponentId?: string | null }) => {
    const values = useSquadValues();
    const opponent = opponentId ? values?.clubs?.[opponentId] : null;
    const own = values?.clubs?.[FENERBAHCE_ESPN_ID];
    if (!opponent?.total || !own?.total) return null;

    return (
        <section aria-label="Kadro değeri">
            <h3 className="text-[15px] font-bold text-[var(--app-text)]">Kadro değeri</h3>
            <p className="mt-2.5 flex items-baseline justify-between gap-3 text-sm font-bold tabular-nums">
                <span className="text-[var(--app-text)]">{formatMarketValue(opponent.total)}</span>
                <span className="text-yellow-400">{formatMarketValue(own.total)}</span>
            </p>
            <div className="mt-2 flex h-1.5 gap-1" aria-hidden="true">
                <span className="rounded-full bg-slate-400" style={{ flex: opponent.total }} />
                <span className="rounded-full bg-yellow-400" style={{ flex: own.total }} />
            </div>
            <p className="mt-4 text-xs text-[var(--app-muted)]">En değerli oyuncular, SofaScore tahmini</p>
            <div className="mt-1 grid grid-cols-2 gap-5">
                <PlayerValues club={opponent} label="Rakibin en değerli oyuncuları" />
                <PlayerValues club={own} label="Fenerbahçe’nin en değerli oyuncuları" />
            </div>
        </section>
    );
};

export default SquadValueComparison;
