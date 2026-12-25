import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useDataSource } from '../../contexts/dataSourceContextDef';
import { loadFixtureList } from '../../hooks/useFixtureData';
import { fetchPlayerDirectory, fetchSeasonPlayerData } from '../../services/api';
import { buildSeasonAppearances, type PlayerAppearances, type SeasonAppearances, type SeasonMatch } from '../../utils/appearances';
import { localizeTeamName } from '../../utils/localize';
import { findByPlayerName } from '../../utils/playerIdentity';
import type { Player } from '../../types';
import BottomSheet from '../BottomSheet';
import PlayerImage from '../PlayerImage';
import TeamLogo from '../TeamLogo';
import SkeletonCard from './SkeletonCard';

const SHOWN_ON_PAGE = 3;
const TITLE = 'Kim Ne Kadar Oynadı?';

const formatDate = (date: number) => new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' });

const describeCounts = ({ starts, substitute }: PlayerAppearances, total: number) => [
    starts > 0 ? `${starts} ilk 11` : null,
    substitute > 0 ? `${substitute} sonradan` : null,
    total > starts + substitute ? `${total - starts - substitute} maçta yok` : null
].filter(Boolean).join(', ');

const PlayerSummary = ({ player, photo, total }: { player: PlayerAppearances; photo?: string | null; total: number }) => (
    <>
        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-slate-800">
            <PlayerImage
                src={photo}
                alt=""
                className="h-full w-full object-cover"
                fallback={<span className="flex h-full w-full items-center justify-center text-sm font-bold text-white">{player.name.slice(0, 1)}</span>}
            />
        </span>
        <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[15px] font-semibold text-[var(--app-text)]">{player.name}</span>
                <span className="shrink-0 text-xs text-[var(--app-muted)]">
                    <b className="text-[15px] tabular-nums text-[var(--app-text)]">{player.starts + player.substitute}</b> maç
                </span>
            </span>
            <span className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-[var(--app-wash-strong)]" aria-hidden="true">
                <span className="bg-yellow-400" style={{ width: `${(player.starts / total) * 100}%` }} />
                <span className="bg-slate-400" style={{ width: `${(player.substitute / total) * 100}%` }} />
            </span>
        </span>
    </>
);

const ROLE = {
    started: { label: 'ilk 11', bar: 'bg-yellow-400' },
    substitute: { label: 'sonradan girdi', bar: 'bg-slate-400' }
};

const MatchGrid = ({ player, matches, logos }: { player: PlayerAppearances; matches: SeasonMatch[]; logos: Record<string, string | null> }) => (
    <div className="pb-4">
        <p className="text-xs text-[var(--app-text-soft)]">{describeCounts(player, matches.length)}</p>
        <ul className="mt-3 grid grid-cols-7 gap-x-2 gap-y-3">
            {matches.map((match) => {
                const role = player.roles[match.id] ? ROLE[player.roles[match.id]] : null;
                const opponent = localizeTeamName(match.opponentName);
                const label = `${opponent}, ${formatDate(match.date)}: ${role?.label ?? 'oynamadı'}`;
                return (
                    <li key={match.id} title={label} className="flex flex-col items-center gap-1.5">
                        <span className="sr-only">{label}</span>
                        <span aria-hidden="true" className={role ? '' : 'opacity-25 grayscale'}>
                            <TeamLogo teamId={null} name={opponent} logoUrl={logos[match.id]} wrapperClassName="h-7 w-7" />
                        </span>
                        <span aria-hidden="true" className={`h-1 w-5 rounded-full ${role?.bar ?? ''}`} />
                    </li>
                );
            })}
        </ul>
    </div>
);

const Legend = () => (
    <p className="flex gap-3 text-xs text-[var(--app-muted)]">
        {[ROLE.started.bar, ROLE.substitute.bar].map((bar, index) => (
            <span key={bar} className="flex items-center gap-1.5">
                <span className={`h-1.5 w-4 rounded-full ${bar}`} aria-hidden="true" />
                {index === 0 ? 'İlk 11' : 'Sonradan girdi'}
            </span>
        ))}
    </p>
);

/** The three most used players; the window behind them has everyone, match by match. */
const SquadAppearances = ({ seasonStartYear }: { seasonStartYear: number }) => {
    const { modes } = useDataSource();
    const [season, setSeason] = useState<SeasonAppearances | null>(null);
    const [failed, setFailed] = useState(false);
    const [squad, setSquad] = useState<Player[]>([]);
    const [logos, setLogos] = useState<Record<string, string | null>>({});
    const [sheetOpen, setSheetOpen] = useState(false);
    const [openPlayer, setOpenPlayer] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        setSeason(null);
        setFailed(false);
        setLogos({});
        fetchSeasonPlayerData(seasonStartYear).then(
            ({ matches }) => active && setSeason(buildSeasonAppearances(matches)),
            (error) => {
                console.error('Appearances could not be loaded:', error);
                if (active) setFailed(true);
            }
        );
        fetchPlayerDirectory().then((players) => active && setSquad(players), () => undefined);
        return () => {
            active = false;
        };
    }, [seasonStartYear]);

    // The crests come from the fixture list and are only needed in the window.
    useEffect(() => {
        if (!sheetOpen) return;
        let active = true;
        loadFixtureList(seasonStartYear, modes.fixtures === 'cache', false).then(
            (fixtures) => active && setLogos(Object.fromEntries(
                (fixtures?.matches ?? []).map((match) => [String(match.id), match.opponentTeam?.logo ?? null])
            )),
            () => undefined
        );
        return () => {
            active = false;
        };
    }, [modes.fixtures, seasonStartYear, sheetOpen]);

    if (failed) {
        return (
            <section className="page-section">
                <h3 className="text-sm font-bold text-white">{TITLE}</h3>
                <p className="mt-3 text-xs text-rose-300">Maç kadroları yüklenemedi.</p>
            </section>
        );
    }
    if (!season) return <SkeletonCard lines={3} />;
    // Seasons before the lineups were kept have nothing to show.
    if (season.matches.length === 0) return null;

    const { matches } = season;
    const players = season.players.map((player) => {
        const known = findByPlayerName(squad, player.name);
        return { player: known ? { ...player, name: known.name } : player, photo: known?.photo, key: player.name };
    });
    const subtitle = `${matches.length} lig ve Avrupa maçı`;
    const openSheet = (key: string | null) => {
        setOpenPlayer(key);
        setSheetOpen(true);
    };

    return (
        <section className="page-section">
            <h3 className="text-sm font-bold text-white">{TITLE}</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>
            <ul className="mt-1">
                {players.slice(0, SHOWN_ON_PAGE).map(({ player, photo, key }) => (
                    <li key={key} className="border-b border-white/5">
                        <button type="button" aria-haspopup="dialog" onClick={() => openSheet(key)} className="flex w-full items-center gap-3 py-3 text-left">
                            <PlayerSummary player={player} photo={photo} total={matches.length} />
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                        </button>
                    </li>
                ))}
            </ul>
            <div className="mt-1 flex items-center justify-between gap-3">
                <Legend />
                <button type="button" aria-haspopup="dialog" onClick={() => openSheet(null)} className="flex min-h-11 shrink-0 items-center gap-1 text-xs font-semibold text-slate-200">
                    Tüm oyuncular
                    <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                </button>
            </div>

            {sheetOpen && (
                <BottomSheet title={TITLE} subtitle={subtitle} onClose={() => setSheetOpen(false)}>
                    <div className="px-5 pb-3">
                        <Legend />
                        <ul className="mt-1">
                            {players.map(({ player, photo, key }) => {
                                const expanded = openPlayer === key;
                                return (
                                    <li key={key} className="border-b border-[var(--app-border)] last:border-0">
                                        <button type="button" aria-expanded={expanded} onClick={() => setOpenPlayer(expanded ? null : key)} className="flex w-full items-center gap-3 py-3 text-left">
                                            <PlayerSummary player={player} photo={photo} total={matches.length} />
                                            <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--app-muted)] transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                                        </button>
                                        {expanded && <MatchGrid player={player} matches={matches} logos={logos} />}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </BottomSheet>
            )}
        </section>
    );
};

export default SquadAppearances;
