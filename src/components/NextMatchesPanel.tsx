import TeamLogo from './TeamLogo';
import type { MatchData } from '../types';
import { localizeTeamName } from '../utils/localize';

interface NextMatchesPanelProps {
    next3Matches: MatchData[];
}

const FENERBAHCE_ID: number = 3052;

const NextMatchesPanel: React.FC<NextMatchesPanelProps> = ({ next3Matches }) => {
    return (
        <div className="next-matches-panel page-section">
            <div className="flex items-center gap-2 mb-1">
                <span className="text-base font-bold">Sonraki Maçlar</span>
            </div>
            <div>
                {next3Matches.length > 0 ? next3Matches.map((match: MatchData, idx: number) => {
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
                            <div className="flex flex-col items-center px-3 shrink-0">
                                <span className="text-[11px] text-slate-400">{date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</span>
                                <span className="text-sm font-bold">{date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span>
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
                }) : (
                    <div className="text-center text-slate-500 text-xs py-4">Maç bilgisi yükleniyor...</div>
                )}
            </div>
        </div>
    );
};

export default NextMatchesPanel;
