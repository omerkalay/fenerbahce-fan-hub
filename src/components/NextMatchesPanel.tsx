import TeamLogo from './TeamLogo';
import { ClockNote, ClockTag } from './ClockNote';
import type { MatchData } from '../types';
import { localizeTeamName } from '../utils/localize';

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
            <div className="flex items-baseline justify-between gap-2 mb-1">
                <span className="text-base font-bold">Sonraki Maçlar</span>
                <ClockNote />
            </div>
            <div>
                {upcoming.map((match: MatchData, idx: number) => {
                    const date = new Date(match.startTimestamp * 1000);
                    const homeTeam = match.homeTeam;
                    const awayTeam = match.awayTeam;
                    const isFbHome = homeTeam.id === FENERBAHCE_ID;

                    return (
                        <div key={match.id || idx} className="flex items-center justify-between border-b border-white/5 py-3 last:border-0 last:pb-0">
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                                <TeamLogo
                                    teamId={isFbHome ? FENERBAHCE_ID : homeTeam.id}
                                    name={homeTeam.name}
                                    wrapperClassName="w-8 h-8 rounded-full bg-white/5 p-1 flex-shrink-0 border border-white/10"
                                    imageClassName="object-contain"
                                />
                                <span className="text-sm max-[359px]:text-xs font-medium truncate">{localizeTeamName(homeTeam.name)}</span>
                            </div>
                            <div className="flex flex-col items-center px-2 shrink-0">
                                <span className="text-[11px] text-slate-400">{date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span>
                                <span className="text-sm font-bold">{date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}<ClockTag /></span>
                            </div>
                            <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                                <span className="text-sm max-[359px]:text-xs font-medium truncate text-right">{localizeTeamName(awayTeam.name)}</span>
                                <TeamLogo
                                    teamId={!isFbHome ? FENERBAHCE_ID : awayTeam.id}
                                    name={awayTeam.name}
                                    wrapperClassName="w-8 h-8 rounded-full bg-white/5 p-1 flex-shrink-0 border border-white/10"
                                    imageClassName="object-contain"
                                />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default NextMatchesPanel;
