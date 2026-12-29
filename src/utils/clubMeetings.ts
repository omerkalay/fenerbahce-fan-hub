import type { FixtureMatch, FixtureTeam, PastMeeting, PastMeetings } from '../types';

/** Same as the backend's list of results, which starts with the 2016/17 season. */
const SINCE_YEAR = 2016;

export interface ClubMeetings {
    team: Pick<FixtureTeam, 'shortName' | 'logo'>;
    next: FixtureMatch | null;
    past: PastMeetings & { matches: PastMeeting[] };
}

const toMeeting = (match: FixtureMatch): PastMeeting | null => {
    const fenerbahceScore = Number.parseInt(match.fbTeam.score ?? '', 10);
    const opponentScore = Number.parseInt(match.opponentTeam.score ?? '', 10);
    if (!match.status.completed || Number.isNaN(fenerbahceScore) || Number.isNaN(opponentScore)) return null;
    return {
        id: match.id,
        date: match.date,
        league: match.competitionKey ?? '',
        opponentId: match.opponentTeam.id ?? '',
        opponentName: match.opponentTeam.shortName || match.opponentTeam.name,
        isHome: match.isFbHome,
        fenerbahceScore,
        opponentScore,
        ...(match.competitionGroup === 'friendly' ? { isFriendly: true } : {})
    };
};

const isLeagueOrEurope = ({ league, isFriendly }: PastMeeting) => !isFriendly && (league === 'tur.1' || league.startsWith('uefa.'));

/** Our matches against one club, for clubs without a table of their own. Null when there are none. */
export const buildClubMeetings = (fixtures: FixtureMatch[], results: PastMeeting[]): ClubMeetings | null => {
    const listed = fixtures.map(toMeeting).filter((meeting) => meeting !== null);
    // The stored results know about penalty shootouts, so they win over the fixture list.
    const matches = [...new Map([...listed, ...results].map((meeting) => [meeting.id, meeting])).values()]
        .sort((left, right) => Date.parse(right.date) - Date.parse(left.date));
    const next = fixtures
        .filter(({ status }) => !status.completed && status.state === 'pre')
        .sort((left, right) => Date.parse(left.date) - Date.parse(right.date))[0] ?? null;
    if (matches.length === 0 && !next) return null;

    const margins = matches.filter(isLeagueOrEurope).map((meeting) => meeting.fenerbahceScore - meeting.opponentScore);
    return {
        team: fixtures[0]?.opponentTeam ?? { shortName: matches[0].opponentName, logo: `https://a.espncdn.com/i/teamlogos/soccer/500/${matches[0].opponentId}.png` },
        next,
        past: {
            sinceYear: SINCE_YEAR,
            record: {
                played: margins.length,
                won: margins.filter((margin) => margin > 0).length,
                drawn: margins.filter((margin) => margin === 0).length,
                lost: margins.filter((margin) => margin < 0).length
            },
            matches
        }
    };
};
