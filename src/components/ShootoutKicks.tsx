import { Fragment } from 'react';
import { localizePlayerName } from '../utils/playerDisplay';
import type { MatchShootout } from '../types';

interface ShootoutTeam {
    name: string;
    logo: string | null;
}

interface ShootoutKicksProps {
    shootout: MatchShootout;
    home: ShootoutTeam;
    away: ShootoutTeam;
}

const surnameOf = (name: string): string => localizePlayerName(name).split(' ').pop() || 'Oyuncu';

/** The dots of the league's Penaltı Tablosu: full for a goal, hollow for a miss. */
const Dot = ({ scored, own = false }: { scored: boolean; own?: boolean }) => {
    const tone = scored
        ? own ? 'bg-yellow-400' : 'bg-slate-300'
        : own ? 'border-2 border-yellow-400/70' : 'border-2 border-slate-500';
    return <span className={`h-3 w-3 shrink-0 rounded-full ${tone}`} aria-hidden="true" />;
};

/** Who scored and who missed in the shootout, in the order they stepped up. */
const ShootoutKicks = ({ shootout, home, away }: ShootoutKicksProps) => {
    const kicks = shootout.kicks ?? [];
    if (kicks.length === 0) return null;

    return (
        <section className="mb-3" aria-label="Penaltı Atışları">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-bold text-white">Penaltı Atışları</h3>
                <span className="flex items-center gap-3 text-xs text-slate-400">
                    <span className="flex items-center gap-1.5"><Dot scored />Gol</span>
                    <span className="flex items-center gap-1.5"><Dot scored={false} />Kaçtı</span>
                </span>
            </div>
            <ul className="mt-1">
                {([['home', home], ['away', away]] as const).map(([side, team]) => {
                    const own = team.name === 'Fenerbahçe';
                    const tone = own ? 'text-yellow-400' : 'text-white';
                    const taken = kicks.filter((kick) => kick.side === side);
                    return (
                        <li key={side} className="flex gap-3 border-b border-white/[0.07] py-3">
                            {team.logo
                                ? <img src={team.logo} alt="" className="h-7 w-7 shrink-0 object-contain" />
                                : <span className="h-7 w-7 shrink-0" />}
                            <div className="min-w-0 flex-1">
                                <div className="flex min-h-7 items-center gap-3">
                                    <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${tone}`}>{team.name}</span>
                                    {/* Five to a row, so the rounds of both teams stay under each other. */}
                                    <span className="flex w-[5.25rem] shrink-0 flex-wrap gap-1.5">
                                        {taken.map((kick, index) => <Dot key={index} scored={kick.scored} own={own} />)}
                                    </span>
                                    <span className={`w-5 shrink-0 text-right text-base font-bold tabular-nums ${tone}`}>{shootout[side]}</span>
                                </div>
                                <p className="mt-1 text-xs text-slate-400">
                                    {taken.map((kick, index) => (
                                        <Fragment key={index}>
                                            {index > 0 && ' · '}
                                            <span className={kick.scored ? 'font-semibold text-white' : ''}>
                                                {surnameOf(kick.player)}
                                                <span className="sr-only">{kick.scored ? ' gol' : ' kaçırdı'}</span>
                                            </span>
                                        </Fragment>
                                    ))}
                                </p>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
};

export default ShootoutKicks;
