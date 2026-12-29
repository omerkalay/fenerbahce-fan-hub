import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useFormerPlayers } from '../../hooks/useFormerPlayers';
import { useRankingPhotos } from '../../hooks/useRankingPhotos';
import { fetchPlayerDirectory } from '../../services/api';
import type { FormerPlayer, FormerPlayerMatch, Player } from '../../types';
import { changeInPlace } from '../../utils/keepInPlace';
import { localizeTeamName } from '../../utils/localize';
import { localizePlayerName } from '../../utils/playerDisplay';
import { findByPlayerName } from '../../utils/playerIdentity';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import BottomSheet from '../BottomSheet';
import MatchEventIcon, { AssistBootIcon } from '../MatchEventIcon';
import TeamLogo from '../TeamLogo';
import PlayerAvatar from './PlayerAvatar';

const SHOWN_ON_PAGE = 3;
const TITLE = 'Eski Futbolcularımız';
const SUBTITLE = 'Yeni kulüplerinde bu sezon, lig maçları';

const COUNTRIES: Record<string, string> = {
    arg: 'Arjantin', aus: 'Avustralya', aut: 'Avusturya', bel: 'Belçika', bra: 'Brezilya', chi: 'Şili', chn: 'Çin', col: 'Kolombiya',
    cyp: 'Kıbrıs', cze: 'Çekya', den: 'Danimarka', ecu: 'Ekvador', eng: 'İngiltere', esp: 'İspanya', fra: 'Fransa', ger: 'Almanya',
    gre: 'Yunanistan', hun: 'Macaristan', ita: 'İtalya', jpn: 'Japonya', kor: 'Güney Kore', ksa: 'Suudi Arabistan', mex: 'Meksika',
    ned: 'Hollanda', nor: 'Norveç', per: 'Peru', pol: 'Polonya', por: 'Portekiz', qat: 'Katar', rou: 'Romanya', rus: 'Rusya',
    sco: 'İskoçya', sui: 'İsviçre', swe: 'İsveç', tur: 'Türkiye', uae: 'BAE', usa: 'ABD'
};

const GOAL_EVENT = { isGoal: true };

const describeClub = ({ teamName, league }: FormerPlayer) => (
    [localizeTeamName(teamName), COUNTRIES[league.split('.')[0]]].filter(Boolean).join(', ')
);

const Numbers = ({ player }: { player: FormerPlayer }) => (player.isKeeper ? (
    <span className="shrink-0 text-xs text-slate-400"><b className="text-base tabular-nums text-white">{player.matches}</b> maç</span>
) : (
    <span className="flex shrink-0 items-center gap-2.5 text-base font-bold tabular-nums text-white">
        <span className="flex items-center gap-1.5">
            <MatchEventIcon event={GOAL_EVENT} className="h-4 w-4" />
            <span className="min-w-[1.25rem]">{player.goals}<span className="sr-only"> gol</span></span>
        </span>
        <span className="flex items-center gap-1.5">
            <AssistBootIcon className="h-4 w-4" />
            <span className="min-w-[0.75rem]">{player.assists}<span className="sr-only"> asist</span></span>
        </span>
    </span>
));

const PlayerSummary = ({ player, photo }: { player: FormerPlayer; photo?: string | null }) => (
    <>
        <PlayerAvatar name={player.name} photo={photo} team={{ id: player.teamId, name: player.teamName }} />
        <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-white">{localizePlayerName(player.name)}</span>
            <span className="block truncate text-xs text-slate-400">{describeClub(player)}</span>
        </span>
        <Numbers player={player} />
    </>
);

const LastMatch = ({ match }: { match: FormerPlayerMatch }) => {
    const opponent = localizeTeamName(match.opponentName);
    return (
        <li title={opponent} className="flex min-w-0 flex-col items-center gap-1.5">
            <TeamLogo teamId={null} name={opponent} logoUrl={buildEspnTeamLogoUrl(match.opponentId)} wrapperClassName="h-7 w-7" />
            <span className="text-xs font-semibold tabular-nums text-slate-300">
                <span className="sr-only">{opponent} </span>{match.score}-{match.opponentScore}
            </span>
            <span className="flex min-h-4 flex-wrap justify-center gap-0.5">
                {Array.from({ length: match.goals }, (_, index) => <MatchEventIcon key={`g${index}`} event={GOAL_EVENT} className="h-4 w-4" />)}
                {Array.from({ length: match.assists }, (_, index) => <AssistBootIcon key={`a${index}`} className="h-4 w-4" />)}
                <span className="sr-only">{match.goals} gol, {match.assists} asist</span>
            </span>
        </li>
    );
};

const PlayerDetails = ({ player }: { player: FormerPlayer }) => {
    const lastMatches = player.lastMatches ?? [];
    return (
        <div className="pb-4">
            <p className="text-xs text-[var(--app-text-soft)]">
                {lastMatches.length > 0 ? `Son ${lastMatches.length} lig maçı` : 'Maç listesi yok'}
            </p>
            {lastMatches.length > 0 && (
                <ul className="mt-3 grid grid-cols-5 gap-2">
                    {lastMatches.map((match) => <LastMatch key={match.id} match={match} />)}
                </ul>
            )}
        </div>
    );
};

/** Players who left and how they are doing now; the window behind the first three has everyone. */
const FormerPlayerList = () => {
    const players = useFormerPlayers();
    const findPhoto = useRankingPhotos();
    const [directory, setDirectory] = useState<Player[]>([]);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [openPlayer, setOpenPlayer] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        // The archive has photos of players who left lately.
        fetchPlayerDirectory().then((entries) => active && setDirectory(entries), () => undefined);
        return () => {
            active = false;
        };
    }, []);

    if (players.length === 0) return null;

    const photoOf = (player: FormerPlayer) => findPhoto(player.id) ?? findByPlayerName(directory, player.name)?.photo;
    const openSheet = (id: string | null) => {
        setOpenPlayer(id);
        setSheetOpen(true);
    };

    return (
        <section className="page-section" aria-label={TITLE}>
            <h3 className="text-base font-bold text-white">{TITLE}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{SUBTITLE}</p>
            <ul className="mt-1">
                {players.slice(0, SHOWN_ON_PAGE).map((player) => (
                    <li key={player.id} className="border-b border-white/5">
                        <button type="button" aria-haspopup="dialog" onClick={() => openSheet(player.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
                            <PlayerSummary player={player} photo={photoOf(player)} />
                            <ChevronRight className="-ml-1 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        </button>
                    </li>
                ))}
            </ul>
            {players.length > SHOWN_ON_PAGE && (
                <button type="button" aria-haspopup="dialog" onClick={() => openSheet(null)} className="flex min-h-11 w-full items-center justify-center gap-1.5 text-xs text-slate-400 transition-colors hover:text-slate-300">
                    Daha Fazla
                    <ChevronRight size={14} aria-hidden="true" />
                </button>
            )}

            {sheetOpen && (
                <BottomSheet title={TITLE} subtitle={SUBTITLE} onClose={() => setSheetOpen(false)}>
                    <ul className="px-5">
                        {players.map((player) => {
                            const expanded = openPlayer === player.id;
                            return (
                                <li key={player.id} className="border-b border-[var(--app-border)] last:border-0">
                                    <button type="button" aria-expanded={expanded} onClick={({ currentTarget }) => changeInPlace(currentTarget, () => setOpenPlayer(expanded ? null : player.id))} className="flex w-full items-center gap-3 py-2.5 text-left">
                                        <PlayerSummary player={player} photo={photoOf(player)} />
                                        <ChevronDown className={`-ml-1 h-4 w-4 shrink-0 text-[var(--app-muted)] transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                                    </button>
                                    {expanded && <PlayerDetails player={player} />}
                                </li>
                            );
                        })}
                    </ul>
                </BottomSheet>
            )}
        </section>
    );
};

export default FormerPlayerList;
