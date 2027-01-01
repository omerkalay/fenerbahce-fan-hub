// ─── Common ───────────────────────────────────────────────

export interface Team {
  id: number;
  name: string;
  shortName?: string;
  slug?: string;
  nameCode?: string;
}

// ─── SofaScore / Backend cached data ─────────────────────

export interface Tournament {
  id?: number;
  name: string;
  slug?: string;
  qualificationOrPreliminary?: boolean;
  uniqueTournament?: {
    name: string;
    slug?: string;
    id?: number;
  };
}

export interface RoundInfo {
  name?: string;
  round?: number;
  slug?: string;
}

export interface MatchData {
  id: number;
  startTimestamp: number;
  homeTeam: Team;
  awayTeam: Team;
  tournament: Tournament;
  roundInfo?: RoundInfo;
  slug?: string;
  timeValid?: boolean;
  winnerCode?: number;
  homeScore?: {
    current?: number;
    display?: number | string;
    normaltime?: number;
    overtime?: number;
    penalties?: number;
  };
  awayScore?: {
    current?: number;
    display?: number | string;
    normaltime?: number;
    overtime?: number;
    penalties?: number;
  };
  venue?: {
    name?: string;
    stadium?: { name?: string };
    city?: { name?: string };
  };
  status?: {
    code?: number;
    description?: string;
    type?: string;
  };
}

export interface CachedMatchPayload {
  nextMatch: MatchData | null;
  next3Matches: MatchData[];
  timestamp: number;
  seasonState?: SeasonState;
  season?: SeasonMeta | null;
}

export type SeasonState = 'active' | 'offseason' | 'unknown';

export interface SeasonMeta {
  startYear: number;
  label: string;
}

export interface MatchStatusPayload {
  nextMatch: MatchData | null;
  next3Matches: MatchData[];
  seasonState: SeasonState;
  season: SeasonMeta | null;
  matchFetchStatus?: 'pending' | 'ok' | 'error' | null;
  lastUpdate: number | null;
}

// ─── Squad / Player ──────────────────────────────────────

export interface Player {
  id: number;
  name: string;
  position: string;
  /** Where the player really starts, missing while there are too few lineups to tell. */
  role?: string | null;
  number?: number;
  photo?: string;
  /** SofaScore's estimate in euros, missing for some players. */
  marketValue?: number | null;
  /** When the contract ends, missing for some players. */
  contractUntil?: number | null;
  former?: boolean;
}

/** An opponent whose photo is stored on our side. */
export interface OpponentPlayer {
  id: number;
  name: string;
  photo: string;
}

// ─── Live Match (ESPN via backend) ───────────────────────

export interface LiveMatchTeam {
  id?: string | number;
  name: string;
  logo?: string;
  score?: string;
}

export interface MatchEvent {
  clock: string;
  player: string;
  playerOut?: string;
  team?: string;
  type?: string;
  isGoal?: boolean;
  isPenalty?: boolean;
  isOwnGoal?: boolean;
  isYellowCard?: boolean;
  isRedCard?: boolean;
  isSubstitution?: boolean;
  assist?: string;
}

export interface MatchStat {
  name: string;
  label?: string;
  homeValue: string;
  awayValue: string;
  key?: string;
}

export type ShotResult = 'goal' | 'saved' | 'post' | 'blocked' | 'off';

/** Positions are percentages of the pitch as the shooting team attacks it. */
export interface MatchShot {
  clock: string;
  team: string;
  player: string;
  result: ShotResult;
  x: number;
  y: number;
  endX?: number;
  endY?: number;
  isPenalty?: boolean;
}

export type MatchLeaderStat = 'totalShots' | 'shotsOnTarget' | 'goalAssists' | 'foulsSuffered' | 'saves';

export interface MatchLeader {
  name: string;
  value: number;
  /** The other players with the same number, in no order. */
  tiedWith?: string[];
}

export interface MatchLeaderRow {
  stat: MatchLeaderStat;
  /** Missing when nobody on that side has one. */
  home?: MatchLeader | null;
  away?: MatchLeader | null;
}

export interface ShootoutKick {
  side: 'home' | 'away';
  player: string;
  scored: boolean;
}

export interface MatchShootout {
  home: number;
  away: number;
  /** In the order they were taken. */
  kicks?: ShootoutKick[];
}

export interface LiveMatchData {
  matchId?: string;
  startTimestamp?: number;
  /** Set for Turkish cup matches, which come without statistics. */
  source?: 'sofascore';
  /** Set when the source has sent nothing new for a while: how long ago the score was read. */
  scoreAgeMs?: number;
  /** Penalty shootout, not counted in the score. */
  shootout?: MatchShootout | null;
  matchState: 'pre' | 'in' | 'post' | 'no-match' | 'unsupported';
  displayClock?: string;
  statusDetail?: string;
  /** When the final whistle was first seen, on the live and archived payloads. */
  postMarkedAt?: number;
  finalizedAt?: number;
  homeTeam?: LiveMatchTeam;
  awayTeam?: LiveMatchTeam;
  events?: MatchEvent[];
  stats?: MatchStat[];
  lineups?: MatchLineups | null;
  shots?: MatchShot[] | null;
  leaders?: MatchLeaderRow[] | null;
}

export type LiveMatchState = 'countdown' | 'checking' | 'pre' | 'in' | 'post' | 'unsupported' | 'idle';

// ─── Multi-provider Fixtures ─────────────────────────────

export type FixtureSource = 'espn' | 'sofascore';
export type FixtureCompetitionGroup = 'superlig' | 'europe' | 'cup' | 'friendly';

export interface FixtureTeam {
  id: string | null;
  name: string;
  shortName: string;
  abbreviation: string | null;
  logo: string | null;
  score: string | null;
  winner: boolean;
}

export interface FixtureMatchStatus {
  state: string;
  completed: boolean;
  description: string | null;
  detail: string | null;
  shortDetail: string | null;
}

export interface FixtureMatch {
  id: string;
  source: FixtureSource;
  summaryAvailable: boolean;
  date: string;
  timeValid: boolean;
  competitionName: string;
  competitionKey: string | null;
  competitionGroup: FixtureCompetitionGroup | null;
  competitionLabel: string | null;
  roundLabel: string | null;
  venueName: string | null;
  venueCity: string | null;
  status: FixtureMatchStatus;
  homeTeam: FixtureTeam;
  awayTeam: FixtureTeam;
  isFbHome: boolean;
  fbTeam: FixtureTeam;
  opponentTeam: FixtureTeam;
  resultCode: 'G' | 'M' | 'B' | null;
  resultLabel: string | null;
  /** Penalty shootout of a finished cup match, not counted in the score. */
  shootout?: { home: number; away: number } | null;
}

export interface FixtureData {
  source: string;
  seasonStartYear: number;
  season: unknown;
  team: unknown;
  matches: FixtureMatch[];
  error?: boolean;
  warning?: string | null;
}

export type EspnTeam = FixtureTeam;
export type EspnFixtureMatch = FixtureMatch;
export type EspnFixtureData = FixtureData;

export interface CupFixturePayload {
  source: 'SofaScore';
  seasonStartYear: number;
  lastUpdate: number | null;
  matches: MatchData[];
}

// ─── ESPN Standings ──────────────────────────────────────

export interface StandingsTeam {
  id: string;
  name: string;
  logo: string;
}

export interface StandingsRow {
  team: StandingsTeam;
  rank: number;
  points: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
}

export interface StandingsData {
  id: string;
  name: string;
  rows: StandingsRow[];
}

export interface LeagueMatchTeam {
  id: string;
  name: string;
  shortName: string;
}

export interface LeagueMatch {
  id: string;
  date: string;
  timeValid: boolean;
  completed: boolean;
  postponed: boolean;
  home: LeagueMatchTeam;
  away: LeagueMatchTeam;
  homeGoals: number | null;
  awayGoals: number | null;
}

export interface LiveLeagueMatch extends LeagueMatch {
  state: 'pre' | 'live' | 'finished';
  /** Turkish clock text, only while the match is on. */
  clock: string | null;
  homeLogo: string | null;
  awayLogo: string | null;
}

/** A league table with today's running scores in it. */
export interface LiveStandings {
  rows: StandingsRow[];
  /** False once today's matches are over and the table is only newer than the official one. */
  live: boolean;
  /** Running score by team id, the team's own goals first. */
  scores: Record<string, string>;
}

export type DataSourceResource = 'fixtures' | 'standings' | 'statistics';
export type DataSourceMode = 'espn' | 'cache';
export type DataSourceModes = Record<DataSourceResource, DataSourceMode>;

export interface CachedSnapshot<T> {
  data: T;
  fetchedAt: number;
  lastAttemptAt: number;
  status: 'ok' | 'error';
  errorCode?: string | null;
}

// UEFA Journey

export type UefaCompetitionKey = 'champions' | 'europa' | 'conference';
export type UefaParticipationState =
  | 'qualifying'
  | 'league_phase'
  | 'knockout'
  | 'eliminated'
  | 'awaiting_transition'
  | 'not_participating'
  | 'unknown';
export type UefaPathStageStatus =
  | 'completed'
  | 'active'
  | 'upcoming'
  | 'awaiting'
  | 'bypassed'
  | 'transferred'
  | 'eliminated'
  | 'locked';

export interface UefaCompetition {
  key: UefaCompetitionKey;
  name: string;
  shortName: string;
  mainSlug: string;
  qualifierSlug: string;
  qualifierName: string;
}

export interface UefaJourneyTeam {
  id: string;
  name: string;
  shortName: string;
  abbreviation: string | null;
  logo: string | null;
  score?: string | null;
  aggregateScore?: number | null;
  shootoutScore?: number | null;
  winner?: boolean;
}

export interface UefaJourneyMatch {
  id: string;
  date: string | null;
  seasonYear: number | null;
  competitionKey: UefaCompetitionKey;
  competitionName: string;
  competitionSlug: string;
  qualifying: boolean;
  stageKey: string;
  stageLabel: string;
  status: {
    state: string;
    completed: boolean;
    detail: string | null;
  };
  homeTeam: UefaJourneyTeam;
  awayTeam: UefaJourneyTeam;
  notes: string[];
}

export interface UefaPathStage {
  key: string;
  label: string;
  competitionKey: UefaCompetitionKey | null;
  competitionName: string | null;
  status: UefaPathStageStatus;
  matches: UefaJourneyMatch[];
  aggregate: Record<string, number> | null;
  winnerTeamId: string | null;
  position: number | null;
  points: number | null;
}

export interface UefaBracketTie {
  id: string;
  stageKey: string;
  stageLabel: string;
  teams: UefaJourneyTeam[];
  legs: UefaJourneyMatch[];
  aggregate: Record<string, number> | null;
  winnerTeamId: string | null;
  status: 'live' | 'upcoming' | 'completed';
  nextTieId: string | null;
}

export interface UefaBracketStage {
  key: string;
  label: string;
  ties: UefaBracketTie[];
}

export interface UefaBracket {
  competition: UefaCompetition;
  stages: UefaBracketStage[];
}

export interface UefaJourneyPayload {
  source: 'ESPN';
  seasonStartYear: number;
  lastUpdate: number | null;
  stale: boolean;
  participation: {
    state: UefaParticipationState;
    competition: UefaCompetition | null;
    qualifier: UefaCompetition | null;
    phaseLabel: string | null;
  };
  standings: StandingsData | null;
  fenerPath: UefaPathStage[];
  bracket: UefaBracket | null;
}

export interface CountryPointsRow {
  code: string;
  rank: number;
  clubs: number;
  season: number;
  /** Five seasons together. */
  total: number;
}

export interface ClubPointsRow {
  id: string;
  name: string;
  rank: number;
  season: number;
  /** Five seasons together. */
  total: number;
}

export interface CountryPoints {
  seasonStartYear: number;
  updatedAt: number;
  ranking: CountryPointsRow[];
  clubs?: Array<{ id: string; name: string; points: number; played: number }>;
  /** Fenerbahçe with its neighbours in the club ranking, and the other Turkish clubs. */
  clubRanking?: { around: ClubPointsRow[]; turkish?: ClubPointsRow[] } | null;
}

export interface UefaJourneySummary {
  source: 'ESPN';
  seasonStartYear: number | null;
  lastUpdate: number | null;
  stale: boolean;
  state: UefaParticipationState;
  title: string;
  competitionKey: UefaCompetitionKey | null;
  competitionName: string | null;
  qualifierName: string | null;
  phaseLabel: string | null;
}

// ─── Match Summary (backend cached) ─────────────────────

export interface MatchSummaryTeam {
  id?: string | number;
  name?: string;
  logo?: string;
  score?: string;
}

export interface LineupPlayer {
  name: string;
  jersey: string;
  position: string;
  positionCode?: string;
  formationSlot?: string;
  formationPlace?: number;
  positionGroup?: 'GK' | 'DEF' | 'MID' | 'FWD';
  order?: number;
  rating?: number;
}

export interface LineupSubstitution {
  minute: string;
  playerIn: string;
  playerOut: string;
}

export interface TeamLineup {
  teamId: string;
  teamName: string;
  formation: string | null;
  formationSource?: 'espn' | 'manual' | 'inferred';
  starters: LineupPlayer[];
  bench: LineupPlayer[];
  substitutions: LineupSubstitution[];
}

export interface MatchLineups {
  home: TeamLineup | null;
  away: TeamLineup | null;
}

export interface PublishedMatchLineups {
  matchId: string;
  espnEventId?: string;
  league?: string | null;
  homeTeam: MatchSummaryTeam;
  awayTeam: MatchSummaryTeam;
  lineups: MatchLineups;
  sources?: {
    home?: 'espn' | 'manual' | null;
    away?: 'espn' | 'manual' | null;
  };
  publishedAt: number;
  updatedAt: number;
}

export interface MatchSummaryData {
  homeTeam?: MatchSummaryTeam;
  awayTeam?: MatchSummaryTeam;
  statusDetail?: string;
  events?: MatchEvent[];
  stats?: MatchStat[];
  lineups?: MatchLineups | null;
  shots?: MatchShot[] | null;
  leaders?: MatchLeaderRow[] | null;
  shootout?: MatchShootout | null;
}

// ─── National team matches of our players ────────────────

export interface NationalPlayer {
  id: string;
  name: string;
  teamId: string;
  /** Missing when ESPN has no lineup and only a goal shows that the player took part. */
  started?: boolean;
  played: boolean;
  off: boolean;
  /** Missing while the match runs, and when ESPN does not tell the playing time. */
  minutes?: number | null;
  goals: number;
  assists: number;
}

export interface NationalTeam {
  id: string;
  name: string;
  logo?: string | null;
}

export interface NationalMatch {
  id: string;
  date: number;
  state: 'pre' | 'in' | 'post';
  clock?: string;
  home: NationalTeam;
  away: NationalTeam;
  homeScore?: number | null;
  awayScore?: number | null;
  hasLineup?: boolean;
  /** Postponed, abandoned or never finished by ESPN. */
  unplayed?: boolean;
  players: NationalPlayer[];
  /** Our players in the country's previous squad, until the lineup is out. */
  expected: Array<Pick<NationalPlayer, 'id' | 'name' | 'teamId'>>;
}

// ─── Notification Options ────────────────────────────────

export interface NotificationOptions {
  generalNotifications: boolean;
  threeHours: boolean;
  oneHour: boolean;
  thirtyMinutes: boolean;
  fifteenMinutes: boolean;
  predictionReminder: boolean;
  liveGoals: boolean;
  liveMatchEvents: boolean;
  redCards: boolean;
  predictionResult: boolean;
  squadNews: boolean;
  transfers: boolean;
  rivalDrops: boolean;
  shares: boolean;
  nationalGoals: boolean;
  dailyCheck: boolean;
  updatedAt?: number;
}

// ─── Home screen shares ──────────────────────────────────

export type ShareSite = 'x' | 'instagram' | 'youtube' | 'web';

export interface ShareLink {
  url: string;
  site: ShareSite;
  siteName: string;
  title: string;
  text: string;
  author: string;
  handle: string;
}

export interface SharePredictorWinner {
  name: string;
  points: number;
  /** Missing when the fan did not play that game. */
  scorePoints?: number | null;
  xiPoints?: number | null;
  xiCorrect?: number | null;
}

/** The fan, or fans level on points, who predicted a match best. */
export interface SharePredictor {
  winners: SharePredictorWinner[];
  /** Fans level with the winners who did not fit in the list. */
  others: number;
  points: number;
  participants: number;
  opponentName: string;
  fenerbahceIsHome: boolean;
  fenerbahce?: number | null;
  opponent?: number | null;
  /** The match went to extra time, so the score is the one after 90 minutes. */
  regulationOnly?: boolean;
}

/** A 24-hour home screen share: an admin's photo or link, or the automatic predictor card. */
export interface ShareItem {
  id: string;
  kind: 'image' | 'link' | 'predictor';
  caption: string;
  createdAt: number;
  expiresAt: number;
  hasImage: boolean;
  thumb?: string;
  link?: ShareLink;
  predictor?: SharePredictor;
}

/** A question the admin asks on the home screen; it closes by itself. */
export interface FanPoll {
  id: string;
  question: string;
  options: Array<{ key: string; label: string }>;
  createdAt: number;
  closesAt: number;
}

export interface MatchReactionItem {
  reaction: string;
  name: string;
  at: number;
  minute?: string;
}

/** `laugh`, `fire`, `heart`, or the emoji itself for anything else a fan picks. */
export type ShareReaction = string;

// ─── Formation Builder ───────────────────────────────────

export interface PositionCoord {
  top: string;
  left: string;
}

export type FormationName =
  | '4-3-3'
  | '4-4-2'
  | '4-2-3-1'
  | '4-1-4-1'
  | '3-5-2'
  | '4-1-2-1-2 Diamond';

export type FormationPositions = Record<string, PositionCoord>;
export type Formations = Record<FormationName, FormationPositions>;
export type PitchPlayers = Record<string, Player>;

export interface FormationDraftPlayer {
  slot: string;
  id: number;
  name: string;
  position: string;
  number: number;
}

export interface FormationDraft {
  formation: FormationName;
  players: FormationDraftPlayer[];
  updatedAt?: number;
}

export interface AdminLineupSettings {
  autoPublishLineups: boolean;
  autoPushLineups: boolean;
}

// ─── Event Visual Type ───────────────────────────────────

export type EventVisualType = 'goal' | 'substitution' | 'red-card' | 'yellow-card' | 'neutral';

// ─── Statistics ─────────────────────────────────────────

/** What ESPN counts for a player besides goals and assists. */
export interface PlayerStatDetail {
  matches: number;
  shots: number;
  shotsOnTarget: number;
  foulsCommitted: number;
  foulsSuffered: number;
  offsides: number;
  saves: number;
  conceded: number;
}

export interface PlayerStat {
  playerId: string;
  name: string;
  goals: number;
  assists: number;
  appearances: number;
  leagueGoals: number;
  leagueAssists: number;
  europaGoals: number;
  europaAssists: number;
  /** Missing for a competition without a match and in older snapshots. */
  leagueDetail?: PlayerStatDetail;
  europaDetail?: PlayerStatDetail;
  photoUrl?: string;
}

export interface FormMatch {
  match: FixtureMatch;
  scored: number;
  conceded: number;
  /** Fenerbahçe's share in percent, when the match details have it. */
  possession: number | null;
}

export interface PlayerStatusEntry {
  playerId?: string;
  source?: "squad" | "manual";
  name: string;
  status: "injured" | "suspended" | "card-risk" | "doubtful" | "fit";
  detail: string;
  returnDate: string;
  updatedAt: number;
}

// ─── Player page ─────────────────────────────────────────

export interface PlayerMatchRow {
  name: string;
  jersey: string;
  started: boolean;
  in?: number | null;
  out?: number | null;
  goals?: number;
  assists?: number;
  yellowCards?: number;
  redCards?: number;
  rating?: number | null;
}

export interface PlayerMatchRecord {
  date: number;
  /** ESPN league slug, or `turkiye-kupasi`. */
  league?: string | null;
  /** Minutes the match lasted, 120 with extra time. */
  length?: number;
  /** The source stopped following the match early, so substitutions may be missing. */
  minutesUnknown?: boolean;
  opponentName: string;
  fenerbahceIsHome: boolean;
  score: { fenerbahce: string; opponent: string };
  players: PlayerMatchRow[];
}

export interface XiPicksRecord {
  predictions: number;
  /** Missing while too few fans predicted to keep each eleven private. */
  picks?: Record<string, number>;
  /** The official eleven, known once the lineup is out. */
  starters?: Array<{ id?: number | null; name: string }>;
}

/** League cards by squad player id. */
export type SeasonCards = Record<string, { yellows: number; reds: number }>;

// ─── Man of the Match ────────────────────────────────────

export interface MotmCandidate {
  key: string;
  name: string;
  jersey: string;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  rating?: number;
}

export interface MotmBallot {
  matchId: string;
  opponentName: string;
  fenerbahceIsHome?: boolean;
  score?: { fenerbahce: string; opponent: string };
  kickoffAt: number | null;
  opensAt: number;
  closesAt: number;
  candidates: MotmCandidate[];
  featuredKeys?: string[];
  featuredBy?: 'rating' | 'contributions';
}

export interface MotmResultSummary {
  winnerKey: string | null;
  winnerName: string;
  votes?: number | null;
  totalVotes?: number;
  seasonStartYear?: number | null;
  seasonCount?: number | null;
  kickoffAt?: number | null;
}

// ─── Score Predictions ───────────────────────────────────

export interface ScorePredictionValue {
  fenerbahce: number;
  opponent: number;
}

export interface ScorePredictionEntry extends ScorePredictionValue {
  updatedAt?: number;
  points?: number;
}

export interface ScorePredictionMeta {
  matchId: string;
  kickoffAt: number;
  opponentName: string;
  fenerbahceIsHome: boolean;
  seasonStartYear: number | null;
}

/** The score after 90 minutes plus stoppage time, which predictions are about. */
export interface ScorePredictionResult extends ScorePredictionValue {
  /** Only on matches that went to extra time: the score after it. */
  extraTimeScore?: ScorePredictionValue;
  predictions: number;
  exact: number;
  outcome: number;
  seasonStartYear: number | null;
  scoredAt: number;
}

export interface PredictionLeaderboardEntry {
  name: string;
  points: number;
  exact: number;
  outcome: number;
  played: number;
  streak: number;
  bestStreak: number;
}

export interface ScorePredictionDistribution {
  total: number;
  fenerbahce: number;
  draw: number;
  opponent: number;
  topScores?: Array<ScorePredictionValue & { count: number }>;
}

export interface PredictionHistoryEntry {
  matchId: string;
  fenerbahce: number;
  opponent: number;
  actualFenerbahce: number;
  actualOpponent: number;
  extraTimeScore?: ScorePredictionValue;
  points: number;
  exact: boolean;
  opponentName: string;
  fenerbahceIsHome: boolean;
  kickoffAt: number | null;
}

export interface XiPredictionPlayer {
  id: number;
  name: string;
  number?: number | null;
  /** Place in the formation, missing in older predictions. */
  slot?: string;
}

export interface XiPredictionEntry {
  players: XiPredictionPlayer[];
  formation?: string | null;
  updatedAt?: number;
  points?: number;
  correct?: number;
}

export interface XiPredictionMeta extends ScorePredictionMeta {
  lockAt: number;
}

export interface XiPredictionResult {
  predictions: number;
  perfect: number;
  averageCorrect: number;
  starters?: string[];
  scoredAt: number;
}

export interface XiLeaderboardEntry {
  name: string;
  points: number;
  correct: number;
  perfect: number;
  best: number;
  played: number;
}

export interface XiHistoryEntry {
  matchId: string;
  correct: number;
  points: number;
  opponentName: string;
  fenerbahceIsHome: boolean;
  kickoffAt: number | null;
}

export interface RankLeaderboardEntry {
  name: string;
  points: number;
}

export interface RankHistoryEntry {
  seasonStartYear: number;
  round: 'summer' | 'winter';
  rank: number;
  actualRank: number;
  points: number;
  scoredAt: number;
}

export interface RankPredictionResult {
  rank: number;
  teamCount: number;
  predictions: number;
  exact: number;
  scoredAt: number;
}

// ─── Opponent Analysis ───────────────────────────────────

export type FormResultCode = 'W' | 'D' | 'L';

export interface OpponentStanding {
  rank: number | null;
  points: number | null;
  played: number | null;
  group?: string | null;
}

export interface OpponentFormGame {
  result: FormResultCode;
  date: string | null;
  isHome: boolean;
  /** Missing in answers stored before v2.53. */
  opponentId?: string;
  opponentName: string;
  teamScore: number | null;
  opponentScore: number | null;
  competition?: string | null;
}

export interface HeadToHeadGame {
  date: string | null;
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  fenerbahceResult: FormResultCode;
  fenerbahceIsHome: boolean;
}

export interface PastMeeting {
  id: string;
  date: string;
  league: string;
  opponentId: string;
  opponentName: string;
  isHome: boolean;
  fenerbahceScore: number;
  opponentScore: number;
  shootout?: { fenerbahce: number; opponent: number };
  /** Left out when ESPN's goals do not add up to the score. */
  goals?: MatchEvent[];
  isFriendly?: boolean;
}

export interface PastMeetings {
  sinceYear: number;
  /** Official matches only; ESPN has no Türkiye Kupası. */
  record: { played: number; won: number; drawn: number; lost: number };
  matches?: PastMeeting[];
}

export interface MatchRecord { won: number; drawn: number; lost: number }

/** Our league and European record against one club since 2016/17. */
export interface OpponentRecord {
  id: string;
  name: string;
  home: MatchRecord;
  away: MatchRecord;
}

export interface Streak {
  kind: 'wins' | 'unbeaten' | 'cleanSheets' | 'scoring';
  scope: 'all' | 'league' | 'leagueHome' | 'leagueAway' | 'europe' | 'europeHome' | 'europeAway';
  /** The longest one since the first season; the running one may be it. */
  best: { length: number; fromYear: number; toYear: number };
  /** Newest first. */
  matches: PastMeeting[];
}

export interface Streaks {
  sinceYear: number;
  updatedAt: number;
  streaks: Streak[];
}

/** A coach's time at Fenerbahçe with its league and European matches. */
export interface CoachRecord {
  name: string;
  start: string;
  /** Missing for the coach of today. */
  end?: string;
  isInterim?: boolean;
  wins: number;
  draws: number;
  losses: number;
  /** Newest first. */
  matches: PastMeeting[];
}

/** A city of our European away matches, with its matches newest first. */
export interface EuropeanTripCity {
  name: string;
  lat: number;
  lon: number;
  matches: PastMeeting[];
}

export interface EuropeanTrips {
  sinceYear: number;
  updatedAt: number;
  cities: EuropeanTripCity[];
}

/** A player in the scorer or assist list of a whole competition. */
export interface LeagueLeader {
  id: string;
  name: string;
  teamId: string;
  teamName: string;
  value: number;
  place: number;
}

export interface LeagueLeaders {
  goals: LeagueLeader[];
  assists: LeagueLeader[];
}

export interface LeagueKeeper {
  id: string;
  name: string;
  teamId: string;
  teamName: string;
  matches: number;
  saves: number;
  conceded: number;
}

export interface LeagueKeepers {
  seasonStartYear: number;
  updatedAt: number;
  /** The best save rate first. */
  keepers: LeagueKeeper[];
}

export interface ValuedPlayer {
  /** SofaScore id. */
  id: string;
  name: string;
  /** Euros. */
  value: number;
}

export interface ClubSquadValue {
  name: string;
  updatedAt: number;
  total: number;
  /** The most valuable first, ten at most. */
  players?: ValuedPlayer[];
}

export interface SquadValues {
  /** ESPN ids of this season's Süper Lig clubs. */
  leagueTeamIds?: string[];
  /** By ESPN team id; opponents from other leagues are in here too. */
  clubs?: Record<string, ClubSquadValue>;
  /** SofaScore ids of players whose photo is stored. */
  photos?: Record<string, boolean>;
}

export interface SharedPlayer {
  name: string;
  /** Ready to show, such as "2019-2020, 2026-"; "?" marks an unknown end. Empty when unknown. */
  fenerbahceYears: string;
  opponentYears: string;
  /** Set for players who are at one of the two clubs right now. */
  playsFor?: 'fenerbahce' | 'opponent';
}

export interface FormerPlayerMatch {
  id: string;
  date: string;
  opponentId: string;
  opponentName: string;
  score: number;
  opponentScore: number;
  goals: number;
  assists: number;
}

/** A player who left Fenerbahçe, with this season's league numbers. */
export interface FormerPlayer {
  id: string;
  name: string;
  teamId: string;
  teamName: string;
  league: string;
  isKeeper: boolean;
  goals: number;
  assists: number;
  matches: number;
  /** Latest first; missing when ESPN has no match list. */
  lastMatches?: FormerPlayerMatch[];
}

export interface FormerPlayers {
  seasonStartYear: number;
  updatedAt: number;
  players?: FormerPlayer[];
}

export type TransferWindow = 'winter' | 'summer';

/** First and last day of a transfer window, such as "2027-02-05". */
export interface WindowDates {
  opens: string;
  closes: string;
}

/** Transfer windows by FIFA's country code. */
export type TransferCountries = Record<string, WindowDates[]>;

/** A player who joined or left. */
export interface Transfer {
  kind: 'in' | 'out';
  name: string;
  /** SofaScore id; missing for players who left before the archive started. */
  playerId?: number;
  espnId?: string;
  position?: Player['position'];
  role?: string;
  /** The club he came from or went to, as long as ESPN knows it. */
  clubId?: string;
  clubName?: string;
  isLoanReturn?: boolean;
  /** When the squad list changed; missing for the moves of the first saved summer. */
  at?: number;
  seasonStartYear: number;
  window: TransferWindow;
}

export interface EuropeanGoal extends Omit<MatchShot, 'team' | 'result'> {
  isOwn: boolean;
  body?: 'left' | 'right' | 'head';
  isFreeKick?: boolean;
}

export interface EuropeanGoalMatch {
  id: string;
  date: string;
  opponentId: string;
  opponentName: string;
  isHome: boolean;
  fenerbahceScore: number;
  opponentScore: number;
  goals?: EuropeanGoal[];
}

export interface EuropeanGoals {
  seasonStartYear: number;
  updatedAt: number;
  matches?: EuropeanGoalMatch[];
}

export interface LeaguePenalty {
  matchId: string;
  date: string;
  /** The club that took it. */
  teamId: string;
  opponentId: string;
  player: string;
  clock: string;
  scored: boolean;
}

/** A lead that did not become a win, or a deficit that did not become a defeat. */
export interface MatchTurn {
  matchId: string;
  date: string;
  teamId: string;
  opponentId: string;
  isHome: boolean;
  /** The widest gap, from the club's side. */
  lead: { own: number; other: number };
  score: { own: number; other: number };
  points: number;
}

/** A club's league season added up; possession is the sum of its shares. */
export interface LeagueTeamTotals {
  matches: number;
  goals: number;
  conceded: number;
  shots: number;
  shotsOnTarget: number;
  shotsAgainst: number;
  possession: number;
  corners: number;
  passes: number;
  accuratePasses: number;
}

export interface LeagueMatches {
  seasonStartYear: number;
  updatedAt: number;
  /** Club names by ESPN id. */
  teams: Record<string, string>;
  /** The matches read so far. */
  matchIds?: string[];
  /** Newest first. */
  penalties?: LeaguePenalty[];
  /** Newest first. */
  droppedLeads?: MatchTurn[];
  comebacks?: MatchTurn[];
  /** By ESPN team id. */
  totals?: Record<string, LeagueTeamTotals>;
}

/** The opponent's starting eleven in its last official match. */
export interface OpponentLineup extends Pick<TeamLineup, 'formation' | 'formationSource' | 'starters'> {
  date: string | null;
  opponentName: string;
}

export interface OpponentScorer {
  name: string;
  goals: number;
  assists: number;
}

export interface OpponentAnalysisData {
  matchId: string;
  league?: string | null;
  opponent: { id: string; name: string; logo: string | null; standing: OpponentStanding | null };
  fenerbahceStanding: OpponentStanding | null;
  form?: OpponentFormGame[];
  headToHead?: HeadToHeadGame[];
  pastMeetings?: PastMeetings | null;
  lastLineup?: OpponentLineup | null;
  /** Goals and assists in the opponent's own league this season. */
  topScorers?: OpponentScorer[] | null;
  sharedPlayers?: SharedPlayer[] | null;
  updatedAt: number;
}

/** A club with its place in the league it is shown in. */
export interface ClubTable {
  row: StandingsRow;
  /** The whole table. */
  rows: StandingsRow[];
  leagueSlug: string;
  leagueName: string;
}

export interface ClubSquadPlayer {
  /** ESPN id. */
  id: string;
  name: string;
  jersey: string | null;
  position: 'G' | 'D' | 'M' | 'F' | null;
  matches: number;
  goals: number;
  assists: number;
}

export interface ClubPlayerNumbers {
  starts: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  yellowCards: number;
  saves: number;
  conceded: number;
  cleanSheets: number;
}

export interface ClubPlayerMatch {
  id: string;
  date: string;
  competition: string;
  opponent: { id: string; name: string; logo: string };
  isHome: boolean;
  /** Home goals first. */
  score: string;
  result: 'W' | 'D' | 'L' | null;
  /** Null when ESPN does not say how he took part. */
  started: boolean | null;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
}

/** One season of another club's player. */
export interface ClubPlayer {
  id: string;
  jersey: string | null;
  position: 'G' | 'D' | 'M' | 'F' | null;
  age: number | null;
  /** Null without a match in that kind of competition. */
  league: ClubPlayerNumbers | null;
  europe: ClubPlayerNumbers | null;
  /** Newest first. */
  lastMatches: ClubPlayerMatch[];
  againstUs: ClubPlayerMatch[];
  formerClubs: Array<{ id: string; name: string; logo: string; seasons: string }>;
}
