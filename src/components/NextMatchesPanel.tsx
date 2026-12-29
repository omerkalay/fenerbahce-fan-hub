import TeamButton from './clubs/TeamButton';
import TeamLogo from './TeamLogo';
import type { MatchData } from '../types';
import { localizeTeamName } from '../utils/localize';
import { FENERBAHCE_ESPN_ID } from '../utils/uefaTies';

interface NextMatchesPanelProps {
    next3Matches: MatchData[];
    /** The match on the big card, which the list never repeats. */
    currentMatch: MatchData;
}

const FENERBAHCE_ID: number = 3052;
const LISTED_MATCHES = 3;

const NextMatchesPanel: React.FC<NextMatchesPanelProps> = ({ next3Matches, currentMatch }) => {
    const upcoming = next3Matches
        .filter((match) => String(match.id) !== String(currentMatch.id) && match.startTimestamp > currentMatch.startTimestamp)
        .slice(0, LISTED_MATCHES);
    if (upcoming.length === 0) return null;

    return (
        <div className="next-matches-panel page-section">
            <div className="flex items-center gap-2 mb-1">
                <span className="text-base font-bold">Sonraki Maçlar</span>
            </div>
            <div>
                {upcoming.map((match: MatchData, idx: number) => {
                    const date = new Date(match.startTimestamp * 1000);
                    const homeTeam = match.homeTeam;
                    const awayTeam = match.awayTeam;
                    const isFbHome = homeTeam.id === FENERBAHCE_ID;
                    const cardOf = (team: MatchData['homeTeam']) => (team.id === FENERBAHCE_ID ? { teamId: FENERBAHCE_ESPN_ID } : { opponent: { matchDate: date.getTime(), name: team.name } });

                    return (
                        <div key={match.id || idx} className="flex items-center justify-between border-b border-white/5 py-3 last:border-0 last:pb-0">
                            <TeamButton {...cardOf(homeTeam)} className="flex items-center gap-2 flex-1 min-w-0">
                                <TeamLogo
                                    teamId={isFbHome ? FENERBAHCE_ID : homeTeam.id}
                                    name={homeTeam.name}
                                    wrapperClassName="w-8 h-8 rounded-full bg-white/5 p-1 flex-shrink-0 border border-white/10"
                                    imageClassName="object-contain"
                                />
                                <span className="text-sm max-[359px]:text-xs font-semibold truncate">{localizeTeamName(homeTeam.name)}</span>
                            </TeamButton>
                            <div className="flex flex-col items-center px-3 shrink-0">
                                <span className="text-xs text-slate-400">{date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span>
                                <span className="text-sm font-bold">{date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <TeamButton {...cardOf(awayTeam)} className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                                <span className="text-sm max-[359px]:text-xs font-semibold truncate text-right">{localizeTeamName(awayTeam.name)}</span>
                                <TeamLogo
                                    teamId={!isFbHome ? FENERBAHCE_ID : awayTeam.id}
                                    name={awayTeam.name}
                                    wrapperClassName="w-8 h-8 rounded-full bg-white/5 p-1 flex-shrink-0 border border-white/10"
                                    imageClassName="object-contain"
                                />
                            </TeamButton>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default NextMatchesPanel;
