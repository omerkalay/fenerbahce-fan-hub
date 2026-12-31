import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import BottomSheet from './BottomSheet';
import PlayerImage from './PlayerImage';
import PlayerButton from './player/PlayerButton';
import { useOpponentPhotos } from '../hooks/useOpponentPhotos';
import { fetchSquadWithFormer } from '../services/api';
import { localizePlayerName } from '../utils/playerDisplay';
import { buildSquadPhotoMaps, findPlayerPhoto, type SquadPhotoMaps } from '../utils/squadPhotoLookup';
import { FENERBAHCE_ESPN_ID } from '../utils/uefaTies';
import type { MatchLeader, MatchLeaderRow, MatchLeaderStat } from '../types';

const LABELS: Record<MatchLeaderStat, string> = {
    totalShots: 'Şut',
    shotsOnTarget: 'İsabetli şut',
    goalAssists: 'Asist',
    foulsSuffered: 'Kazanılan faul',
    saves: 'Kurtarış',
};

const initialsOf = (name: string) => {
    const parts = name.split(' ').filter(Boolean);
    return [parts[0], parts.length > 1 ? parts[parts.length - 1] : '']
        .map((part) => part.slice(0, 1)).join('').toLocaleUpperCase('tr-TR');
};

const Photo = ({ name, findPhoto, className }: { name: string; findPhoto: (name: string) => string | null; className: string }) => (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-slate-300 ${className}`}>
        <PlayerImage
            src={findPhoto(name)}
            alt=""
            className="h-full w-full object-cover object-top"
            fallback={<span aria-hidden="true">{initialsOf(localizePlayerName(name))}</span>}
        />
    </span>
);

const surnameOf = (name: string) => localizePlayerName(name).split(' ').pop() ?? '';

/** Level players in the order of the surnames on the screen. */
const namesOf = ({ name, tiedWith = [] }: MatchLeader) => [name, ...tiedWith]
    .sort((a, b) => surnameOf(a).localeCompare(surnameOf(b), 'tr') || a.localeCompare(b, 'tr'));

interface SideProps {
    side: 'home' | 'away';
    findPhoto: (name: string) => string | null;
    /** ESPN id of the player's club; null for past squads. */
    clubId?: string | number | null;
}

interface LeaderProps extends SideProps {
    leader?: MatchLeader | null;
    onOpenTied: () => void;
}

/** Always one player, so every row looks the same. A shared lead opens the list of level players. */
const Leader = ({ leader, side, findPhoto, clubId, onOpenTied }: LeaderProps) => {
    const isAway = side === 'away';
    if (!leader) {
        return <span className={`text-slate-400 ${isAway ? 'text-right' : ''}`}><span aria-hidden="true">-</span><span className="sr-only">Yok</span></span>;
    }
    const layout = `flex min-w-0 items-center gap-1.5 ${isAway ? 'flex-row-reverse text-right' : 'text-left'}`;
    const [name, ...others] = namesOf(leader);
    const content = (
        <>
            <Photo name={name} findPhoto={findPhoto} className="h-9 w-9 bg-white/10 text-xs max-[359px]:h-8 max-[359px]:w-8 large:h-8 large:w-8" />
            <span className="min-w-0">
                <span className={`flex items-center gap-0.5 text-base font-bold leading-tight tabular-nums text-white ${isAway ? 'justify-end' : ''}`}>
                    {leader.value}
                    {/* Where long surnames need the whole line, the arrow moves up here. */}
                    {others.length > 0 && <ChevronRight className="hidden h-3 w-3 shrink-0 text-slate-400 max-[359px]:block large:block" aria-hidden="true" />}
                </span>
                <span className={`flex items-center gap-0.5 text-xs text-slate-400 ${isAway ? 'justify-end' : ''}`}>
                    <span className="truncate large:text-[0.6875rem]">{surnameOf(name)}</span>
                    {others.length > 0 && <ChevronRight className="h-3 w-3 shrink-0 max-[359px]:hidden large:hidden" aria-hidden="true" />}
                </span>
            </span>
        </>
    );

    if (others.length === 0) return <PlayerButton name={name} club={{ teamId: clubId }} className={layout}>{content}</PlayerButton>;
    return (
        <button type="button" aria-haspopup="dialog" onClick={onOpenTied} className={`transition-opacity hover:opacity-80 active:opacity-60 ${layout}`}>
            {content}
            <span className="sr-only">Eşit oyuncuları göster</span>
        </button>
    );
};

interface MatchLeadersProps {
    leaders?: MatchLeaderRow[] | null;
    /** Fenerbahçe's side; null for past squads, which get no photos and open nothing. */
    squadSide: 'home' | 'away' | null;
    opponentId?: string | number | null;
}

/** The leading player of each side. Renders nothing when the provider has no player numbers. */
export default function MatchLeaders({ leaders, squadSide, opponentId }: MatchLeadersProps) {
    const [photos, setPhotos] = useState<SquadPhotoMaps | null>(null);
    const [open, setOpen] = useState<{ row: MatchLeaderRow; side: 'home' | 'away' } | null>(null);
    const rows = (leaders ?? []).filter((row) => LABELS[row.stat]);
    const needsPhotos = rows.length > 0 && squadSide !== null;

    useEffect(() => {
        if (!needsPhotos) return;
        let active = true;
        fetchSquadWithFormer()
            .then((squad) => { if (active) setPhotos(buildSquadPhotoMaps(squad)); })
            .catch((error) => console.error('Match leader photo load error:', error));
        return () => { active = false; };
    }, [needsPhotos]);

    const findOpponentPhoto = useOpponentPhotos(needsPhotos ? opponentId : null);
    const findSquadPhoto = (name: string) => (photos ? findPlayerPhoto(name, photos) : null);
    const photoFinderOf = (side: 'home' | 'away') => (squadSide === side ? findSquadPhoto : findOpponentPhoto);

    const clubIdOf = (side: 'home' | 'away') => (squadSide === null ? null : squadSide === side ? FENERBAHCE_ESPN_ID : opponentId);

    const sideOf = (side: 'home' | 'away') => ({ side, findPhoto: photoFinderOf(side), clubId: clubIdOf(side) });
    const openLeader = open?.row[open.side];

    if (rows.length === 0) return null;

    return (
        <section aria-label="Maçın enleri" className="mt-7 border-t border-white/[0.07] pt-5">
            <h3 className="text-base font-bold text-white">Maçın enleri</h3>
            <ul className="mt-1 divide-y divide-white/[0.07]">
                {rows.map((row) => (
                    <li key={row.stat} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 py-3 max-[359px]:gap-0.5">
                        <Leader {...sideOf('home')} leader={row.home} onOpenTied={() => setOpen({ row, side: 'home' })} />
                        <span className="w-16 max-[359px]:w-[3.25rem] text-center text-xs font-normal leading-tight text-white">{LABELS[row.stat]}</span>
                        <Leader {...sideOf('away')} leader={row.away} onOpenTied={() => setOpen({ row, side: 'away' })} />
                    </li>
                ))}
            </ul>
            {open && openLeader && (
                <BottomSheet title={LABELS[open.row.stat]} subtitle={`${namesOf(openLeader).length} oyuncu eşit`} onClose={() => setOpen(null)}>
                    <ul className="divide-y divide-white/[0.07] px-5">
                        {namesOf(openLeader).map((name) => (
                            <li key={name}>
                                <PlayerButton name={name} club={{ teamId: clubIdOf(open.side) }} className="flex w-full items-center gap-3 py-3">
                                    <Photo name={name} findPhoto={photoFinderOf(open.side)} className="h-9 w-9 bg-white/10 text-xs" />
                                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{localizePlayerName(name)}</span>
                                    <span className="text-base font-bold tabular-nums text-white">{openLeader.value}</span>
                                </PlayerButton>
                            </li>
                        ))}
                    </ul>
                </BottomSheet>
            )}
        </section>
    );
}
