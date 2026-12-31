import { useEffect, useState } from 'react';
import { loadFixtureList } from '../../hooks/useFixtureData';
import type { ClubCard } from '../../contexts/clubCardsContextDef';
import { fetchClubTable, fetchEspnStandings, fetchPastResults } from '../../services/api';
import type { ClubTable, FixtureMatch } from '../../types';
import { buildClubMeetings, type ClubMeetings } from '../../utils/clubMeetings';
import { localizeTeamName } from '../../utils/localize';
import { findSamePlayer } from '../../utils/opponentPhotoLookup';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import { describeTeam } from '../../utils/teamProfile';
import BottomSheet from '../BottomSheet';
import { SquadHeadValue } from '../HeadValue';
import { CLUB_CARD_LAYER } from '../modalLayers';
import PastMeetingList from '../PastMeetingList';
import TeamCrest from '../TeamCrest';
import { TeamProfile } from '../TeamProfileSheet';

/** Kickoff times of two sources can differ by hours; Fenerbahçe never plays twice within a day. */
const SAME_MATCH_MS = 20 * 3_600_000;

const loadMatches = async (seasonStartYear: number) => (await loadFixtureList(seasonStartYear, false, false))?.matches ?? [];

const findOpponentId = async (matchDate: number, name: string): Promise<string | null> => {
    const seasonStartYear = getCurrentSeasonStartYear(new Date(matchDate));
    const match = (await loadMatches(seasonStartYear)).find(({ date }) => Math.abs(Date.parse(date) - matchDate) < SAME_MATCH_MS);
    if (match?.source === 'espn') return match.opponentTeam.id;
    // Cup matches come from SofaScore; a club of our league is still in the table by its name.
    const table = await fetchEspnStandings('super-lig', seasonStartYear);
    return findSamePlayer(localizeTeamName(name), (table?.rows ?? []).map(({ team }) => team))?.id ?? null;
};

/** What we know about a club without a table: this season's matches against us, the tapped one's season and the older results. */
const loadMeetings = async (id: string | null, name: string, matchDate?: number): Promise<ClubMeetings | null> => {
    const seasons = new Set([getCurrentSeasonStartYear(), ...(matchDate ? [getCurrentSeasonStartYear(new Date(matchDate))] : [])]);
    const [results, ...lists] = await Promise.all([
        id ? fetchPastResults().catch(() => []) : [],
        ...[...seasons].map(loadMatches)
    ]);
    // The two sources use different ids; a club only SofaScore lists is known by its name.
    const isClub = ({ source, opponentTeam }: FixtureMatch) => (
        source === 'espn' ? id !== null && opponentTeam.id === id : name !== '' && localizeTeamName(opponentTeam.name) === localizeTeamName(name)
    );
    return buildClubMeetings(lists.flat().filter(isClub), results.filter(({ opponentId }) => opponentId === id));
};

const formatKickoff = ({ date, timeValid }: FixtureMatch) => new Date(date).toLocaleString('tr-TR', {
    day: 'numeric', month: 'long', weekday: 'long', ...(timeValid ? { hour: '2-digit', minute: '2-digit' } : {})
});

const Meetings = ({ next, past }: ClubMeetings) => (
    <div className="px-5 pb-3">
        {next && (
            <section className="mb-5">
                <h3 className="text-base font-bold text-[var(--app-text)]">Sıradaki maçımız</h3>
                <p className="mt-1 text-sm text-[var(--app-text-soft)]">{formatKickoff(next)}</p>
                <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                    {(next.competitionLabel || next.competitionName).replace(/^UEFA /, '')} · {next.isFbHome ? 'İç saha' : 'Deplasman'}
                </p>
            </section>
        )}
        {past.matches.length > 0 && <PastMeetingList pastMeetings={past} matches={past.matches} />}
    </div>
);

/** Any club's page: its table first, since the page is built around the club's row. */
const ClubSheet = ({ card, onClose }: { card: Extract<ClubCard, { kind: 'team' | 'opponent' }>; onClose: () => void }) => {
    const teamId = card.kind === 'team' ? card.teamId : null;
    const { matchDate } = card;
    const name = card.kind === 'opponent' ? card.name : '';
    const [table, setTable] = useState<ClubTable | null>(null);
    const [meetings, setMeetings] = useState<ClubMeetings | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        const load = async () => {
            const id = teamId ?? (matchDate ? await findOpponentId(matchDate, name) : null);
            const loaded = id ? await fetchClubTable(id).catch((error) => {
                console.error('Club table could not be loaded:', error);
                return null;
            }) : null;
            const found = loaded ? null : await loadMeetings(id, name, matchDate);
            if (!active) return;
            setTable(loaded);
            setMeetings(found);
            setFailed(!loaded && !found);
        };
        load().catch((error) => {
            console.error('Club could not be loaded:', error);
            if (active) setFailed(true);
        });
        return () => {
            active = false;
        };
    }, [matchDate, name, teamId]);

    const team = table?.row.team ?? (meetings && { id: '', name: meetings.team.shortName, logo: meetings.team.logo ?? '' });
    const head = table ? describeTeam(table) : { title: localizeTeamName(meetings?.team.shortName || name) || 'Takım' };
    return (
        <BottomSheet
            {...head}
            note={table && <SquadHeadValue teamId={table.row.team.id} />}
            icon={team?.logo && <TeamCrest team={team} className="h-14 w-14" />}
            layer={CLUB_CARD_LAYER}
            onClose={onClose}
        >
            {table && <TeamProfile {...table} seasonStartYear={getCurrentSeasonStartYear()} />}
            {meetings && <Meetings {...meetings} />}
            {!table && !meetings && (
                <div className="px-5 pb-3">
                    {failed
                        ? <p className="py-6 text-center text-sm text-[var(--app-muted)]">Bu takımın bilgisi şu anda yok.</p>
                        : <div className="h-96 animate-pulse rounded-xl bg-[var(--app-wash)]" role="status" aria-label="Takım yükleniyor" />}
                </div>
            )}
        </BottomSheet>
    );
};

export default ClubSheet;
