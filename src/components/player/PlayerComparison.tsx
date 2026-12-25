import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, X } from 'lucide-react';
import PlayerImage from '../PlayerImage';
import { usePlayerProfile, type PlayerProfile } from '../../hooks/usePlayerProfile';
import { comparePlayers, RATE_MIN_MINUTES, type ComparisonInput, type ComparisonRow } from '../../utils/playerComparison';
import { localizePlayerName } from '../../utils/playerDisplay';
import { findByPlayerName } from '../../utils/playerIdentity';
import { describePosition, playsSimilarPosition } from '../../utils/playerPosition';
import { formatSeasonLabel } from '../../utils/seasons';
import type { PlayerSheetTarget } from '../../contexts/playerSheetContextDef';
import type { Player, PlayerStat } from '../../types';

interface Candidate {
    name: string;
    player: Player | null;
}

const ICON_BUTTON = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--app-muted)]';

const surnameOf = (name: string) => name.split(' ').slice(-1)[0];

/** Everyone who played that season, except the players already on screen. */
const listCandidates = (stats: PlayerStat[], squad: Player[], taken: string[]): Candidate[] => {
    const played = stats.filter((stat) => stat.appearances > 0);
    const hidden = taken.map((name) => findByPlayerName(played, name));
    return played
        .filter((stat) => !hidden.includes(stat))
        .sort((left, right) => right.appearances - left.appearances)
        .map((stat) => {
            const player = findByPlayerName(squad, stat.name);
            return { name: localizePlayerName(player?.name || stat.name), player };
        });
};

const Face = ({ player, name, className }: { player: Player | null; name: string; className: string }) => (
    <span className={`block shrink-0 overflow-hidden rounded-full bg-slate-800 ${className}`}>
        <PlayerImage
            src={player?.photo}
            alt=""
            className="h-full w-full object-cover"
            fallback={<span className="flex h-full w-full items-center justify-center text-sm font-bold text-white">{player?.number || name.slice(0, 1)}</span>}
        />
    </span>
);

const Frame = ({ title, onBack, onClose, children }: { title: string; onBack: () => void; onClose: () => void; children: ReactNode }) => (
    <>
        <header className="flex shrink-0 items-center px-2 py-2">
            <button type="button" onClick={onBack} aria-label="Geri" className={ICON_BUTTON}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
            <h2 id="player-sheet-title" className="min-w-0 flex-1 truncate text-center text-lg font-bold text-[var(--app-text)]">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Kapat" className={ICON_BUTTON}><X className="h-5 w-5" aria-hidden="true" /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">{children}</div>
    </>
);

const CandidateList = ({ title, candidates, onPick }: { title: string; candidates: Candidate[]; onPick: (candidate: Candidate) => void }) => (
    <section className="mb-4">
        <h3 className="text-sm font-bold text-[var(--app-text)]">{title}</h3>
        <ul>
            {candidates.map((candidate) => (
                <li key={candidate.name} className="border-b border-[var(--app-border)] last:border-0">
                    <button type="button" onClick={() => onPick(candidate)} className="flex w-full items-center gap-3 py-2.5 text-left">
                        <Face player={candidate.player} name={candidate.name} className="h-10 w-10" />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-semibold text-[var(--app-text)]">{candidate.name}</span>
                            {candidate.player && <span className="block text-xs text-[var(--app-muted)]">{describePosition(candidate.player)}</span>}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--app-subtle)]" aria-hidden="true" />
                    </button>
                </li>
            ))}
        </ul>
    </section>
);

const PlayerHead = ({ name, player, onChange }: { name: string; player: Player | null; onChange: () => void }) => (
    <th scope="col" className="w-[6.5rem] pb-3 align-top font-normal">
        <button type="button" onClick={onChange} aria-label={`${name}, oyuncuyu değiştir`} className="flex w-full flex-col items-center text-center">
            <Face player={player} name={name} className="h-16 w-16" />
            <span className="mt-2 flex max-w-full items-center gap-1 text-[15px] font-bold leading-tight text-[var(--app-text)]">
                <span className="min-w-0 truncate">{surnameOf(name)}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--app-muted)]" aria-hidden="true" />
            </span>
            {player && <span className="mt-0.5 text-xs text-[var(--app-muted)]">{describePosition(player)}</span>}
        </button>
    </th>
);

const TableRow = ({ row }: { row: ComparisonRow }) => (
    <tr className="border-t border-[var(--app-border)]">
        <th scope="row" className="py-2.5 text-left text-[15px] font-normal text-[var(--app-text-soft)]">{row.label}</th>
        {row.values.map((value, side) => (
            <td key={side} className={`py-2.5 text-center text-[17px] tabular-nums ${row.leader === side ? 'font-black text-[var(--app-accent)]' : 'font-semibold text-[var(--app-text-soft)]'}`}>{value}</td>
        ))}
    </tr>
);

const toInput = ({ player, stat, matches, awards, seasonState }: PlayerProfile): ComparisonInput => ({
    player, stat, matches, awards: seasonState === 'ready' ? awards : null
});

const ComparisonTable = ({ left, right, season, onChange }: {
    left: PlayerSheetTarget;
    right: PlayerSheetTarget;
    season: number;
    onChange: (side: 0 | 1) => void;
}) => {
    const profiles = [usePlayerProfile(left), usePlayerProfile(right)];
    const names = [left, right].map((target, side) => localizePlayerName(profiles[side].player?.name || target.name));
    if (profiles.some(({ statsState, seasonState }) => statsState === 'loading' || seasonState === 'loading')) {
        return <div role="status" aria-label="Yükleniyor" className="h-96 animate-pulse rounded-2xl bg-[var(--app-wash)]" />;
    }
    if (profiles.some(({ statsState }) => statsState === 'error')) {
        return <p className="py-6 text-center text-sm text-[var(--app-muted)]">Oyuncu verileri yüklenemedi.</p>;
    }

    const { totals, rates, tooFewMinutes } = comparePlayers(toInput(profiles[0]), toInput(profiles[1]));
    const short = names.filter((_, side) => tooFewMinutes[side]).map(surnameOf);
    // Without match rows the minutes are missing rather than few.
    const minutesKnown = totals.some(({ label, values }) => label === 'Dakika' && !values.includes('-'));
    const showsRating = totals.some(({ label }) => label === 'Puan ortalaması');
    return (
        <>
            <table className="w-full table-fixed border-collapse">
                <thead>
                    <tr>
                        <td className="pb-3 align-bottom text-xs text-[var(--app-muted)]">{formatSeasonLabel(season)}</td>
                        {names.map((name, side) => (
                            <PlayerHead key={side} name={name} player={profiles[side].player} onChange={() => onChange(side as 0 | 1)} />
                        ))}
                    </tr>
                </thead>
                <tbody>{totals.map((row) => <TableRow key={row.label} row={row} />)}</tbody>
                {rates.length > 0 && (
                    <tbody>
                        <tr className="border-t border-[var(--app-border)]">
                            <th scope="rowgroup" colSpan={3} className="pb-2 pt-5 text-left text-sm font-bold text-[var(--app-text)]">90 dakika başına</th>
                        </tr>
                        {rates.map((row) => <TableRow key={row.label} row={row} />)}
                    </tbody>
                )}
            </table>
            {short.length > 0 && minutesKnown && (
                <section className="border-t border-[var(--app-border)] pt-5">
                    <h3 className="text-sm font-bold text-[var(--app-text)]">90 dakika başına</h3>
                    <p className="mt-1 text-[13px] text-[var(--app-muted)]">{short.join(' ve ')} için süre henüz az (en az {RATE_MIN_MINUTES} dakika).</p>
                </section>
            )}
            <p className="mt-4 text-xs leading-relaxed text-[var(--app-subtle)]">
                Sayılar Süper Lig ve Avrupa maçlarındandır, toplam dakikaya Türkiye Kupası da dahildir. Hazırlık maçları sayılmaz.{showsRating && ' Puanlar SofaScore.'}
            </p>
        </>
    );
};

interface PlayerComparisonProps {
    target: PlayerSheetTarget;
    profile: PlayerProfile;
    onBack: () => void;
    onClose: () => void;
}

/** Picks a second player and shows both side by side, inside the player's window. */
const PlayerComparison = ({ target, profile, onBack, onClose }: PlayerComparisonProps) => {
    const [pair, setPair] = useState<[PlayerSheetTarget, PlayerSheetTarget | null]>([target, null]);
    const [picking, setPicking] = useState<0 | 1 | null>(1);
    const [left, right] = pair;
    const topRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // The tapped button leaves the screen, so the focus goes back to the window.
        topRef.current?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
    }, [picking]);

    const marker = <div ref={topRef} hidden />;
    if (picking == null && right) {
        return (
            <>
                {marker}
                <Frame key="table" title="Karşılaştırma" onBack={onBack} onClose={onClose}>
                    <ComparisonTable left={left} right={right} season={profile.season} onChange={setPicking} />
                </Frame>
            </>
        );
    }

    const candidates = listCandidates(profile.seasonStats, profile.squad, pair.flatMap((entry) => (entry ? [entry.name] : [])));
    const staying = picking === 0 && right ? right : left;
    const reference = findByPlayerName(profile.squad, staying.name);
    const isSimilar = ({ player }: Candidate) => Boolean(reference && player && playsSimilarPosition(reference, player));
    const similar = candidates.filter(isSimilar);
    const others = candidates.filter((candidate) => !isSimilar(candidate));
    const pick = ({ name, player }: Candidate) => {
        const picked = { name, playerId: player?.id, seasonStartYear: target.seasonStartYear };
        setPair(picking === 0 ? [picked, right] : [left, picked]);
        setPicking(null);
    };
    return (
        <>
            {marker}
            <Frame key="picker" title={right ? 'Oyuncu seç' : 'İkinci oyuncuyu seç'} onBack={() => (right ? setPicking(null) : onBack())} onClose={onClose}>
                {similar.length > 0 && <CandidateList title="Benzer mevkiler" candidates={similar} onPick={pick} />}
                {others.length > 0 && <CandidateList title={similar.length > 0 ? 'Diğer oyuncular' : 'Oyuncular'} candidates={others} onPick={pick} />}
                {candidates.length === 0 && <p className="py-6 text-center text-sm text-[var(--app-muted)]">Bu sezon karşılaştırılacak başka oyuncu yok.</p>}
            </Frame>
        </>
    );
};

export default PlayerComparison;
