import { useEffect, useState } from 'react';
import { loadFixtureList } from '../../hooks/useFixtureData';
import type { ClubCard } from '../../contexts/clubCardsContextDef';
import { fetchClubTable, fetchEspnStandings } from '../../services/api';
import type { ClubTable } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { findSamePlayer } from '../../utils/opponentPhotoLookup';
import { getCurrentSeasonStartYear } from '../../utils/seasons';
import { describeTeam } from '../../utils/teamProfile';
import BottomSheet from '../BottomSheet';
import { CLUB_CARD_LAYER } from '../modalLayers';
import TeamCrest from '../TeamCrest';
import { TeamProfile } from '../TeamProfileSheet';

/** Kickoff times of two sources can differ by hours; Fenerbahçe never plays twice within a day. */
const SAME_MATCH_MS = 20 * 3_600_000;

const findOpponentId = async (matchDate: number, name: string): Promise<string | null> => {
    const seasonStartYear = getCurrentSeasonStartYear(new Date(matchDate));
    const fixtures = await loadFixtureList(seasonStartYear, false, false);
    const match = (fixtures?.matches ?? []).find(({ date }) => Math.abs(Date.parse(date) - matchDate) < SAME_MATCH_MS);
    if (match?.source === 'espn') return match.opponentTeam.id;
    // Cup matches come from SofaScore; a club of our league is still in the table by its name.
    const table = await fetchEspnStandings('super-lig', seasonStartYear);
    return findSamePlayer(localizeTeamName(name), (table?.rows ?? []).map(({ team }) => team))?.id ?? null;
};

/** Any club's page: its table first, since the page is built around the club's row. */
const ClubSheet = ({ card, onClose }: { card: Extract<ClubCard, { kind: 'team' | 'opponent' }>; onClose: () => void }) => {
    const teamId = card.kind === 'team' ? card.teamId : null;
    const matchDate = card.kind === 'opponent' ? card.matchDate : 0;
    const name = card.kind === 'opponent' ? card.name : '';
    const [table, setTable] = useState<ClubTable | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        const load = async () => {
            const id = teamId ?? await findOpponentId(matchDate, name);
            return id ? fetchClubTable(id) : null;
        };
        load().catch((error) => {
            console.error('Club could not be loaded:', error);
            return null;
        }).then((loaded) => {
            if (!active) return;
            setTable(loaded);
            setFailed(loaded === null);
        });
        return () => {
            active = false;
        };
    }, [matchDate, name, teamId]);

    const head = table ? describeTeam(table) : { title: localizeTeamName(name) || 'Takım' };
    return (
        <BottomSheet {...head} icon={table && <TeamCrest team={table.row.team} className="h-14 w-14" />} layer={CLUB_CARD_LAYER} onClose={onClose}>
            {table && <TeamProfile {...table} seasonStartYear={getCurrentSeasonStartYear()} />}
            {!table && (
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
