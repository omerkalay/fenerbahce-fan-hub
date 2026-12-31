import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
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

interface LeaderProps {
    leader?: MatchLeader | null;
    side: 'home' | 'away';
    findPhoto: (name: string) => string | null;
    /** ESPN id of the player's club; null for past squads. */
    clubId?: string | number | null;
}

const Leader = ({ leader, side, findPhoto, clubId }: LeaderProps) => {
    const isAway = side === 'away';
    if (!leader) {
        return <span className={`text-slate-400 ${isAway ? 'text-right' : ''}`}><span aria-hidden="true">-</span><span className="sr-only">Yok</span></span>;
    }
    // Two players share the lead: both names. More of them: how many, since the names do not fit.
    const names = [leader.name, ...(leader.sharedWith ? [leader.sharedWith] : [])];
    const count = 1 + (leader.others ?? 0);
    const isCrowd = count > names.length;
    const surnameOf = (name: string) => localizePlayerName(name).split(' ').pop();
    const value = <span className="block text-base font-bold leading-tight tabular-nums text-white">{leader.value}</span>;
    const layout = `flex min-w-0 items-center gap-1.5 ${isAway ? 'flex-row-reverse text-right' : ''}`;

    if (isCrowd) {
        return (
            <span className={layout}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-300 max-[359px]:h-8 max-[359px]:w-8">
                    <Users className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                    {value}
                    <span className="block text-xs text-slate-400">{count} oyuncu</span>
                </span>
            </span>
        );
    }

    if (names.length === 1) {
        return (
            <PlayerButton name={leader.name} club={{ teamId: clubId }} className={layout}>
                <Photo name={leader.name} findPhoto={findPhoto} className="h-9 w-9 bg-white/10 text-xs max-[359px]:h-8 max-[359px]:w-8" />
                <span className="min-w-0">
                    {value}
                    <span className="block truncate text-xs text-slate-400">{surnameOf(leader.name)}</span>
                </span>
            </PlayerButton>
        );
    }

    return (
        <span className={layout}>
            <span className="relative h-9 w-9 shrink-0 max-[359px]:h-8 max-[359px]:w-8">
                <Photo name={names[1]} findPhoto={findPhoto} className="absolute bottom-0 right-0 h-6 w-6 bg-slate-800 text-xs" />
                <Photo name={names[0]} findPhoto={findPhoto} className="absolute left-0 top-0 h-6 w-6 bg-slate-800 text-xs ring-2 ring-[var(--app-surface)]" />
            </span>
            <span className="min-w-0">
                {value}
                {names.map((name) => (
                    <PlayerButton key={name} name={name} club={{ teamId: clubId }} className={`block max-w-full truncate text-xs text-slate-400 ${isAway ? 'ml-auto !text-right' : ''}`}>
                        {surnameOf(name)}
                    </PlayerButton>
                ))}
            </span>
        </span>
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

    if (rows.length === 0) return null;

    return (
        <section aria-label="Maçın enleri" className="mt-7 border-t border-white/[0.07] pt-5">
            <h3 className="text-base font-bold text-white">Maçın enleri</h3>
            <ul className="mt-1 divide-y divide-white/[0.07]">
                {rows.map((row) => (
                    <li key={row.stat} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 py-3 max-[359px]:gap-0.5">
                        <Leader leader={row.home} side="home" findPhoto={photoFinderOf('home')} clubId={clubIdOf('home')} />
                        <span className="w-16 max-[359px]:w-[3.25rem] text-center text-xs font-normal leading-tight text-slate-400">{LABELS[row.stat]}</span>
                        <Leader leader={row.away} side="away" findPhoto={photoFinderOf('away')} clubId={clubIdOf('away')} />
                    </li>
                ))}
            </ul>
        </section>
    );
}
