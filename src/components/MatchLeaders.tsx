import { useEffect, useState } from 'react';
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
        return <span className={`text-slate-500 ${isAway ? 'text-right' : ''}`}><span aria-hidden="true">-</span><span className="sr-only">Yok</span></span>;
    }
    const name = localizePlayerName(leader.name);

    return (
        <PlayerButton name={leader.name} club={{ teamId: clubId }} className={`flex min-w-0 items-center gap-1.5 ${isAway ? 'flex-row-reverse' : ''}`}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-[11px] font-bold text-slate-300">
                <PlayerImage
                    src={findPhoto(leader.name)}
                    alt=""
                    className="h-full w-full object-cover object-top"
                    fallback={<span aria-hidden="true">{initialsOf(name)}</span>}
                />
            </span>
            <span className={`min-w-0 ${isAway ? 'text-right' : ''}`}>
                <span className="block text-lg font-black leading-tight tabular-nums text-white">{leader.value}</span>
                <span className={`flex gap-0.5 text-[13px] text-slate-400 ${isAway ? 'justify-end' : ''}`}>
                    <span className="truncate">{name.split(' ').pop()}</span>
                    {leader.others ? (
                        <span className="shrink-0 text-slate-500">
                            <span aria-hidden="true">+{leader.others}</span>
                            <span className="sr-only">ve {leader.others} oyuncu daha</span>
                        </span>
                    ) : null}
                </span>
            </span>
        </PlayerButton>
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
                    <li key={row.stat} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 py-3">
                        <Leader leader={row.home} side="home" findPhoto={photoFinderOf('home')} clubId={clubIdOf('home')} />
                        <span className="w-16 text-center text-[13px] font-medium leading-tight text-slate-400">{LABELS[row.stat]}</span>
                        <Leader leader={row.away} side="away" findPhoto={photoFinderOf('away')} clubId={clubIdOf('away')} />
                    </li>
                ))}
            </ul>
        </section>
    );
}
