import { useEffect, useState } from 'react';
import { fetchOpponentMatches } from '../../services/api';
import type { MatchRecord, OpponentRecord, PastMeeting } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { countMatches, totalRecord } from '../../utils/opponentRecords';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import BottomSheet from '../BottomSheet';
import { CLUB_CARD_LAYER } from '../modalLayers';
import { MeetingRow } from '../PastMeetingList';
import RecordBar from '../RecordBar';
import TeamLogo from '../TeamLogo';

const Figure = ({ label, value }: { label: string; value: number }) => (
    <div className="min-w-0 flex-1 text-center">
        <dd className="text-2xl font-bold tabular-nums text-[var(--app-text)]">{value}</dd>
        <dt className="mt-0.5 text-xs text-[var(--app-muted)]">{label}</dt>
    </div>
);

const VenueRecord = ({ label, record }: { label: string; record: MatchRecord }) => (
    <div className="min-w-0 flex-1">
        <p className="flex flex-wrap justify-between gap-x-2 text-xs text-[var(--app-muted)]">
            <span className="font-semibold text-[var(--app-text)]">{label}</span>
            {countMatches(record)} maç, {record.won} galibiyet
        </p>
        <span className="mt-1.5 block"><RecordBar {...record} /></span>
    </div>
);

/** Our record against one club and every match behind it. */
const OpponentMeetingsSheet = ({ opponent, onClose }: { opponent: OpponentRecord; onClose: () => void }) => {
    const [matches, setMatches] = useState<PastMeeting[] | null>(null);
    const name = localizeTeamName(opponent.name);
    const total = totalRecord(opponent);

    useEffect(() => {
        let active = true;
        fetchOpponentMatches(opponent.id).then(
            (loaded) => active && setMatches(loaded),
            (error) => {
                console.error('Matches against a club could not be loaded:', error);
                if (active) setMatches([]);
            }
        );
        return () => {
            active = false;
        };
    }, [opponent.id]);

    return (
        <BottomSheet
            title={name}
            subtitle="2016’dan beri, lig ve Avrupa"
            icon={<TeamLogo teamId={null} name={name} logoUrl={buildEspnTeamLogoUrl(opponent.id)} wrapperClassName="h-14 w-14" />}
            layer={CLUB_CARD_LAYER}
            onClose={onClose}
        >
            <div className="px-5">
                <dl className="flex py-2">
                    <Figure label="Galibiyet" value={total.won} />
                    <Figure label="Beraberlik" value={total.drawn} />
                    <Figure label="Mağlubiyet" value={total.lost} />
                </dl>
                <div className="mt-3 space-y-4 border-b border-[var(--app-border)] pb-5">
                    {countMatches(opponent.home) > 0 && <VenueRecord label="İç saha" record={opponent.home} />}
                    {countMatches(opponent.away) > 0 && <VenueRecord label="Deplasman" record={opponent.away} />}
                </div>
                {!matches && <div className="mt-5 h-72 animate-pulse rounded-xl bg-[var(--app-wash)]" role="status" aria-label="Maçlar yükleniyor" />}
                {matches?.length === 0 && <p className="py-6 text-center text-sm text-[var(--app-muted)]">Maçlar şu anda yüklenemedi.</p>}
                {matches && matches.length > 0 && (
                    <ul aria-label="Bütün maçlar">
                        {matches.map((match) => <MeetingRow key={match.id} match={match} />)}
                    </ul>
                )}
            </div>
        </BottomSheet>
    );
};

export default OpponentMeetingsSheet;
