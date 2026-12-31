/**
 * Barrel re-export — preserves the existing import surface.
 * All domain modules live under ./api/ but consumers can still do:
 *   import { fetchMatchStatus, BACKEND_URL } from '../services/api';
 */

export { BACKEND_ORIGIN, BACKEND_URL } from './api/base';
export { submitPollVote } from './api/poll';
export type { PollVoteOption, PollVoteResponse } from './api/poll';
export { submitMotmVote } from './api/motm';
export type { MotmVoteResponse } from './api/motm';
export { fetchShareImage, submitShareReaction } from './api/shares';
export { submitFanPollVote } from './api/fanPolls';
export { submitMatchReaction } from './api/matchReactions';
export { submitRankPrediction, submitScorePrediction, submitXiPrediction } from './api/predictions';
export { fetchMatchStatus, fetchSquad, fetchSquadWithFormer, fetchOpponentPlayers, fetchMatchSummary } from './api/fixtures';
export { fetchPlayerDirectory, fetchSeasonPlayerData, fetchSeasonStats } from './api/player-profile';
export type { SeasonPlayerData } from './api/player-profile';
export { fetchLeagueLeaders } from './api/league-leaders';
export { fetchEspnStandings } from './api/standings';
export { fetchClubPlayer, fetchClubSquad, fetchClubTable, findClubPlayerId } from './api/clubs';
export { fetchOpponentMatches, fetchPastResults } from './api/past-results';
export { fetchLeagueFixtures, fetchTodaysLeagueMatches } from './api/league-fixtures';
export { fetchEspnFenerbahceFixtures } from './api/espn-fixtures';
export { fetchCupFixtures, normalizeCupFixtureMatch } from './api/cup-fixtures';
export { fetchUefaJourney, fetchUefaJourneySummary } from './api/uefa-journey';
export { fetchFenerbahceFixtures } from './api/combined-fixtures';
export { fetchPlayerStats, fetchRecentForm, fetchPlayerStatus, parsePlayerStatus, subscribePlayerStatus } from './api/statistics';
export { FENERBAHCE_ESPN_ID, fetchLeagueResults, fetchPointsRun } from './api/points-race';
