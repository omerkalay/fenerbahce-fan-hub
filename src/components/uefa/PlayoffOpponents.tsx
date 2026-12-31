import type { StandingsRow } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { listPlayoffPairs } from '../../utils/playoffOpponents';
import { formatChance } from '../../utils/titleChances';
import { ChanceSection } from '../ChanceParts';
import TeamButton from '../clubs/TeamButton';
import UefaTeamCrest from '../UefaTeamCrest';

/** Names too long for half a row on a phone, by ESPN id. */
const SHORT_NAMES: Record<string, string> = { 110: 'Inter', 360: 'Man. United', 382: 'Man. City' };

/** Who Fenerbahçe would meet in the play-off round from each pair of places, with the table as it is now. */
const PlayoffOpponents = ({ rows, places }: { rows: StandingsRow[]; places: number[] }) => {
    const pairs = listPlayoffPairs(rows, places);
    if (pairs.length === 0) return null;
    return (
        <ChanceSection title="Play-off’taki olası rakiplerimiz" note="Bugünkü sıralamaya göre">
            <table className="mt-2 w-full text-sm">
                <thead>
                    <tr className="text-left text-xs text-slate-400">
                        <th className="pb-1.5 font-normal">Sıramız</th>
                        <th className="pb-1.5 font-normal large:pr-1.5">İhtimal</th>
                        <th className="pb-1.5 font-normal">Rakip, ikisinden biri</th>
                    </tr>
                </thead>
                <tbody>
                    {pairs.map(({ place, chance, isCurrent, opponents }) => (
                        <tr key={place} className={`border-t border-white/5 ${isCurrent ? 'text-yellow-400' : 'text-white'}`}>
                            <th scope="row" className="w-[3.5rem] whitespace-nowrap py-2.5 text-left font-semibold tabular-nums large:w-[3.125rem]">{place}-{place + 1}.</th>
                            <td className="w-[2.75rem] font-bold large:w-[2.625rem] tabular-nums">{formatChance(chance)}</td>
                            <td className="py-2">
                                <ul className="grid grid-cols-2 gap-x-2 gap-y-1.5 large:gap-x-1 max-[359px]:grid-cols-1">
                                    {opponents.map((team) => (
                                        <li key={team.id} className="min-w-0">
                                            <TeamButton teamId={team.id} className="flex min-h-8 w-full min-w-0 items-center gap-1.5 text-left large:gap-1">
                                                <UefaTeamCrest team={{ ...team, shortName: team.name }} className="h-6 w-6 large:h-5 large:w-5" />
                                                <span className="min-w-0 break-words text-sm leading-4 max-[389px]:text-xs large:text-xs large:max-[389px]:text-[0.6875rem]">{SHORT_NAMES[team.id] ?? localizeTeamName(team.name)}</span>
                                            </TeamButton>
                                        </li>
                                    ))}
                                </ul>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </ChanceSection>
    );
};

export default PlayoffOpponents;
