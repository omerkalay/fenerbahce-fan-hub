import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { ClubCard } from '../../contexts/clubCardsContextDef';
import { useClubPlayerLook } from '../../hooks/useClubPlayerLook';
import { fetchClubPlayer, fetchClubTable, findClubPlayerId } from '../../services/api';
import type { ClubPlayer, ClubPlayerMatch, ClubPlayerNumbers } from '../../types';
import { localizeTeamName, shortTeamName } from '../../utils/localize';
import { formatMarketValue } from '../../utils/marketValue';
import { isFenerbahce } from '../../utils/uefaTies';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import BottomSheet from '../BottomSheet';
import MatchEventIcon from '../MatchEventIcon';
import PlayerBadges from '../match-lineups/PlayerBadges';
import { CLUB_CARD_LAYER } from '../modalLayers';
import PlayerImage from '../PlayerImage';
import TeamCrest from '../TeamCrest';
import TeamButton from './TeamButton';

const POSITIONS = { G: 'Kaleci', D: 'Defans', M: 'Orta saha', F: 'Forvet' };
const SHOWN_FORMER_CLUBS = 4;

type Numbers = Array<[label: string, key: keyof ClubPlayerNumbers]>;
const PLAYER_FIGURES: Numbers = [['İlk 11', 'starts'], ['Gol', 'goals'], ['Asist', 'assists']];
const KEEPER_FIGURES: Numbers = [['İlk 11', 'starts'], ['Kurtarış', 'saves'], ['Yediği gol', 'conceded']];
const PLAYER_ROWS: Numbers = [['Şut', 'shots'], ['İsabetli şut', 'shotsOnTarget'], ['Sarı kart', 'yellowCards']];
const KEEPER_ROWS: Numbers = [['Gol yemediği maç', 'cleanSheets'], ['Sarı kart', 'yellowCards']];

const RESULT_TONES = { W: 'text-emerald-400', D: 'text-[var(--app-text-soft)]', L: 'text-rose-400' };
const dayFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
    <section className="mt-5" aria-label={title}>
        <h3 className="text-sm font-bold text-[var(--app-text)]">{title}</h3>
        <ul className="mt-1">{children}</ul>
    </section>
);

/** `plain` leaves the score white: against us, his win is not good news. */
const MatchRow = ({ match, plain = false }: { match: ClubPlayerMatch; plain?: boolean }) => {
    const role = match.started === null ? (match.isHome ? 'İç saha' : 'Deplasman') : match.started ? 'İlk 11' : 'Sonradan girdi';
    const tone = plain || !match.result ? 'text-[var(--app-text)]' : RESULT_TONES[match.result];
    return (
        <li className="border-b border-[var(--app-border)] last:border-0">
            <TeamButton teamId={match.opponent.id} className="flex w-full items-center gap-3 py-2.5 text-left">
                <TeamCrest team={match.opponent} className="h-7 w-7" />
                <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2 text-[15px] font-semibold">
                        <span className={`truncate ${isFenerbahce(match.opponent.id) ? 'text-yellow-400' : 'text-[var(--app-text)]'}`}>{shortTeamName(match.opponent.name)}</span>
                        <PlayerBadges contribution={match} className="shrink-0" />
                        {match.yellowCards > 0 && <MatchEventIcon event={{ isYellowCard: true }} className="h-3 w-2.5 shrink-0" />}
                        {match.redCards > 0 && <MatchEventIcon event={{ isRedCard: true }} className="h-3 w-2.5 shrink-0" />}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-[var(--app-muted)]">
                        {[dayFormat.format(new Date(match.date)), match.competition, role].filter(Boolean).join(' · ')}
                    </span>
                </span>
                <span className={`shrink-0 text-[15px] font-bold tabular-nums ${tone}`}>{match.score}</span>
            </TeamButton>
        </li>
    );
};

const SeasonNumbers = ({ player }: { player: ClubPlayer }) => {
    const columns = [{ label: 'Lig', numbers: player.league }, { label: 'Avrupa', numbers: player.europe }]
        .flatMap(({ label, numbers }) => (numbers ? [{ label, numbers }] : []));
    if (columns.length === 0) return <p className="py-6 text-center text-sm text-[var(--app-muted)]">Bu sezon lig ya da Avrupa maçı yok.</p>;
    const isKeeper = player.position === 'G';
    const figures = isKeeper ? KEEPER_FIGURES : PLAYER_FIGURES;
    // With a single column the figures above already say these.
    const rows = [...(columns.length > 1 ? figures : []), ...(isKeeper ? KEEPER_ROWS : PLAYER_ROWS)];

    return (
        <>
            <dl className="flex pb-1 pt-4">
                {figures.map(([label, key]) => (
                    <div key={key} className="min-w-0 flex-1 text-center">
                        <dd className="text-2xl font-black tabular-nums text-[var(--app-text)]">{columns.reduce((sum, { numbers }) => sum + numbers[key], 0)}</dd>
                        <dt className="mt-0.5 text-xs text-[var(--app-muted)]">{label}</dt>
                    </div>
                ))}
            </dl>
            {player.againstUs.length > 0 && (
                <Section title="Bize karşı bu sezon">
                    {player.againstUs.map((match) => <MatchRow key={match.id} match={match} plain />)}
                </Section>
            )}
            <table className="mt-4 w-full border-t border-[var(--app-border)] text-[15px]">
                <thead>
                    <tr className="text-xs text-[var(--app-muted)]">
                        <td />
                        {columns.map(({ label }) => <th key={label} scope="col" className="w-[4.5rem] pb-1 pt-3 text-right font-medium">{label}</th>)}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([label, key]) => (
                        <tr key={key} className="border-b border-[var(--app-border)]">
                            <th scope="row" className="py-2.5 text-left font-normal text-[var(--app-text-soft)]">{label}</th>
                            {columns.map((column) => <td key={column.label} className="py-2.5 text-right font-bold tabular-nums text-[var(--app-text)]">{column.numbers[key]}</td>)}
                        </tr>
                    ))}
                </tbody>
            </table>
        </>
    );
};

/** Another club's player: his season, his matches against us and where he played before. */
const ClubPlayerSheet = ({ card, onClose }: { card: Extract<ClubCard, { kind: 'player' }>; onClose: () => void }) => {
    const { teamId, playerId, name } = card;
    const [player, setPlayer] = useState<ClubPlayer | null>(null);
    const [failed, setFailed] = useState(false);
    const [teamName, setTeamName] = useState('');
    const { lookOf } = useClubPlayerLook(teamId);

    useEffect(() => {
        let active = true;
        fetchClubTable(teamId).then((table) => active && setTeamName(table?.row.team.name ?? ''), () => undefined);
        const load = async () => {
            const id = playerId ?? await findClubPlayerId(teamId, name);
            return id ? fetchClubPlayer(id) : null;
        };
        load().catch((error) => {
            console.error('Player could not be loaded:', error);
            return null;
        }).then((loaded) => {
            if (!active) return;
            setPlayer(loaded);
            setFailed(loaded === null);
        });
        return () => {
            active = false;
        };
    }, [name, playerId, teamId]);

    const look = lookOf(name, playerId ?? player?.id);
    const team = { id: teamId, name: teamName, logo: buildEspnTeamLogoUrl(teamId) ?? '' };
    const formerClubs = (player?.formerClubs ?? []).filter(({ id }) => id !== teamId).slice(0, SHOWN_FORMER_CLUBS);
    const about = player && [
        player.jersey && `${player.jersey} numara`,
        player.position && POSITIONS[player.position],
        player.age && `${player.age} yaşında`
    ].filter(Boolean).join(' · ');

    return (
        <BottomSheet
            title={look.name}
            subtitle={about || undefined}
            icon={(
                <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10">
                    <PlayerImage src={card.photo ?? look.photo} alt="" className="h-full w-full object-cover object-top" fallback={<TeamCrest team={team} className="h-9 w-9" />} />
                </span>
            )}
            layer={CLUB_CARD_LAYER}
            onClose={onClose}
        >
            <div className="px-5 pb-3">
                <TeamButton teamId={teamId} className="flex min-h-12 w-full items-center gap-3 border-y border-[var(--app-border)] py-2.5 text-left">
                    <TeamCrest team={team} className="h-6 w-6" />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--app-text)]">{shortTeamName(teamName) || 'Kulübü'}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--app-muted)]" aria-hidden="true" />
                </TeamButton>
                {!player && !failed && <div className="mt-4 h-96 animate-pulse rounded-xl bg-[var(--app-wash)]" role="status" aria-label="Oyuncu yükleniyor" />}
                {failed && <p className="py-6 text-center text-sm text-[var(--app-muted)]">Bu oyuncunun sezonu şu anda yok.</p>}
                {player && <SeasonNumbers player={player} />}
                {player && player.lastMatches.length > 0 && (
                    <Section title={`Son ${player.lastMatches.length} maçı`}>
                        {player.lastMatches.map((match) => <MatchRow key={match.id} match={match} />)}
                    </Section>
                )}
                {look.value !== null && (
                    <dl className="mt-4 flex items-center justify-between gap-4 border-t border-[var(--app-border)] py-3 text-[15px]">
                        <dt className="text-[var(--app-text-soft)]">Piyasa değeri</dt>
                        <dd className="font-bold tabular-nums text-[var(--app-text)]">{formatMarketValue(look.value)}</dd>
                    </dl>
                )}
                {formerClubs.length > 0 && (
                    <Section title="Önceki kulüpleri">
                        {formerClubs.map((club) => (
                            <li key={club.id} className="flex items-center gap-3 border-b border-[var(--app-border)] py-2.5 text-[15px] last:border-0">
                                <TeamCrest team={club} className="h-6 w-6" />
                                <span className="min-w-0 flex-1 truncate font-semibold text-[var(--app-text)]">{localizeTeamName(club.name)}</span>
                                <span className="shrink-0 text-[13px] tabular-nums text-[var(--app-muted)]">{club.seasons}</span>
                            </li>
                        ))}
                    </Section>
                )}
            </div>
        </BottomSheet>
    );
};

export default ClubPlayerSheet;
