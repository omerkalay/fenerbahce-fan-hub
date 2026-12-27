import { useEffect, useMemo, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { onValue, ref } from 'firebase/database';
import BottomSheet from './BottomSheet';
import { ClockNote, ClockTag } from './ClockNote';
import MatchEventIcon, { AssistBootIcon } from './MatchEventIcon';
import PlayerImage from './PlayerImage';
import PlayerButton from './player/PlayerButton';
import { database } from '../firebase';
import { fetchSquad } from '../services/api';
import type { NationalMatch } from '../types';
import {
    describeTotalMinutes, formatNationalDay, formatNationalTime, formatNationalWeekday,
    listNationalMatches, listNationalRows, pickFocusDay, sumNationalPlayers, type NationalRow
} from '../utils/nationalMatches';
import { buildSquadPhotoMaps, findPlayerPhoto, type SquadPhotoMaps } from '../utils/squadPhotoLookup';

/** Rows Pano shows before the rest of a busy match day is opened. */
const SHORT_LIST = 6;

const Marks = ({ goals, assists }: { goals: number; assists: number }) => (
    <>
        {goals > 0 && (
            <span className="flex shrink-0 gap-1" role="img" aria-label={`${goals} gol`}>
                {Array.from({ length: goals }, (_, index) => <MatchEventIcon key={index} event={{ isGoal: true }} className="h-3.5 w-3.5" />)}
            </span>
        )}
        {assists > 0 && (
            <span className="flex shrink-0 gap-1" role="img" aria-label={`${assists} asist`}>
                {Array.from({ length: assists }, (_, index) => <AssistBootIcon key={index} className="h-4 w-4" />)}
            </span>
        )}
    </>
);

const Flag = ({ logo }: { logo: string | null }) => (
    <span className="h-4 w-4 shrink-0">
        {logo && (
            <img
                src={logo}
                alt=""
                className="h-full w-full object-contain"
                onError={(event) => { event.currentTarget.style.display = 'none'; }}
            />
        )}
    </span>
);

const Photo = ({ name, photos, className }: { name: string; photos: SquadPhotoMaps | null; className: string }) => (
    <span className={`block shrink-0 overflow-hidden rounded-full bg-slate-800 ${className}`}>
        <PlayerImage
            src={photos ? findPlayerPhoto(name, photos) : null}
            alt=""
            className="h-full w-full object-cover object-top"
            fallback={<span className="flex h-full w-full items-center justify-center text-sm font-bold text-white">{name.slice(0, 1)}</span>}
        />
    </span>
);

const PlayerRow = ({ row, photos }: { row: NationalRow; photos: SquadPhotoMaps | null }) => {
    const { match } = row;
    const score = match.state === 'pre' ? '-' : `${match.homeScore ?? 0} - ${match.awayScore ?? 0}`;
    return (
        <li className="border-b border-white/5 last:border-0">
            <PlayerButton name={row.name} className="flex w-full items-center gap-3 py-2.5">
                <Photo name={row.name} photos={photos} className="h-11 w-11" />
                <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
                        <span className="truncate">{row.name}</span>
                        <Marks goals={row.goals} assists={row.assists} />
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
                        <Flag logo={row.logo} />
                        <span className="truncate">{match.home.name} {score} {match.away.name}</span>
                        {match.state === 'in' && match.clock && <span className="shrink-0 tabular-nums text-yellow-300">{match.clock}</span>}
                    </span>
                </span>
                <span className="shrink-0 text-right">
                    {row.minutes !== null && (
                        <span className="block text-lg font-bold leading-none tabular-nums text-white">
                            {row.minutes}<span className="ml-0.5 text-xs font-medium text-slate-400">dk</span>
                        </span>
                    )}
                    {row.label && <span className="block text-sm font-semibold leading-none tabular-nums text-white">{row.label}{match.state === 'pre' && <ClockTag />}</span>}
                    {row.note && <span className="mt-1 block text-[11px] text-slate-400">{row.note}</span>}
                </span>
            </PlayerButton>
        </li>
    );
};

const BreakSheet = ({ matches, photos, onClose }: { matches: NationalMatch[]; photos: SquadPhotoMaps | null; onClose: () => void }) => {
    const totals = sumNationalPlayers(matches);
    const upcoming = matches.filter((match) => match.state === 'pre');
    const first = formatNationalDay(matches[0].date);
    const last = formatNationalDay(matches[matches.length - 1].date);

    return (
        <BottomSheet title="Milli Arada Bizimkiler" subtitle={first === last ? first : `${first} - ${last}`} onClose={onClose}>
            <div className="space-y-5 px-5 pt-1">
                {totals.length > 0 && (
                    <section>
                        <h3 className="text-[13px] text-slate-400">Kim ne kadar oynadı?</h3>
                        <ul>
                            {totals.map((total) => (
                                <li key={total.id} className="border-b border-white/5 last:border-0">
                                    <PlayerButton name={total.name} className="flex w-full items-center gap-3 py-2.5">
                                        <Photo name={total.name} photos={photos} className="h-10 w-10" />
                                        <span className="min-w-0 flex-1">
                                            <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
                                                <span className="truncate">{total.name}</span>
                                                <Marks goals={total.goals} assists={total.assists} />
                                            </span>
                                            <span className="mt-0.5 block text-xs text-slate-400">{total.country}</span>
                                        </span>
                                        <span className="shrink-0 text-right">
                                            <span className="block text-sm font-semibold tabular-nums text-white">{describeTotalMinutes(total)}</span>
                                            <span className="mt-0.5 block text-xs text-slate-400">{total.matches} maç</span>
                                        </span>
                                    </PlayerButton>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                {upcoming.length > 0 && (
                    <section>
                        <div className="flex items-baseline justify-between gap-3">
                            <h3 className="text-[13px] text-slate-400">Sıradaki maçlar</h3>
                            <ClockNote />
                        </div>
                        <ul>
                            {upcoming.map((match) => (
                                <li key={match.id} className="border-b border-white/5 py-2.5 last:border-0">
                                    <p className="flex justify-between gap-3 text-sm font-semibold text-white">
                                        <span className="min-w-0 truncate">{match.home.name} - {match.away.name}</span>
                                        <span className="shrink-0 tabular-nums">{formatNationalTime(match.date)}<ClockTag /></span>
                                    </p>
                                    <p className="mt-0.5 flex justify-between gap-3 text-xs text-slate-400">
                                        <span className="min-w-0">{listNationalRows([match]).map((row) => row.name).join(', ')}</span>
                                        <span className="shrink-0">{formatNationalWeekday(match.date)}</span>
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </div>
        </BottomSheet>
    );
};

/** Our players' national matches on Pano. Appears by itself in an international break and leaves with it. */
const NationalMatches = () => {
    const [stored, setStored] = useState<unknown>(null);
    const [now, setNow] = useState(() => Date.now());
    const [open, setOpen] = useState(false);
    const [showAll, setShowAll] = useState(false);
    const [photos, setPhotos] = useState<SquadPhotoMaps | null>(null);
    const matches = useMemo(() => listNationalMatches(stored, now), [stored, now]);
    const inBreak = matches.length > 0;

    useEffect(() => {
        if (!inBreak) return;
        let active = true;
        fetchSquad()
            .then((squad) => { if (active) setPhotos(buildSquadPhotoMaps(squad)); })
            .catch((loadError) => console.error('Squad photos could not be loaded:', loadError));
        return () => { active = false; };
    }, [inBreak]);

    useEffect(() => onValue(ref(database, 'cache/nationalMatches'), (snapshot) => {
        setNow(Date.now());
        setStored(snapshot.val());
    }, (loadError) => {
        console.error('National matches could not be loaded:', loadError);
        setStored(null);
    }), []);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    if (matches.length === 0) return null;
    const shown = pickFocusDay(matches, now);
    const rows = listNationalRows(shown);
    const visible = showAll || rows.length <= SHORT_LIST + 1 ? rows : rows.slice(0, SHORT_LIST);
    const live = shown.some((match) => match.state === 'in');

    return (
        <section className="page-section" aria-label="Milli Arada Bizimkiler">
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Milli aranın tamamını aç"
                className="flex w-full items-start justify-between gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400"
            >
                <span>
                    <span role="heading" aria-level={3} className="flex items-center gap-2 text-base font-bold text-white">
                        Milli Arada Bizimkiler
                        {live && <span className="h-1 w-1 rounded-full bg-yellow-400 motion-safe:animate-live-dot" aria-hidden="true" />}
                    </span>
                    <span className="flex gap-2 text-xs text-slate-400">
                        {formatNationalDay(shown[0].date)}
                        {shown.some((match) => match.state === 'pre') && <ClockNote />}
                    </span>
                </span>
                <Maximize2 className="mt-1 h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden="true" />
            </button>
            <ul className="mt-1.5">
                {visible.map((row) => <PlayerRow key={row.key} row={row} photos={photos} />)}
            </ul>
            {visible.length < rows.length && (
                <button
                    type="button"
                    onClick={() => setShowAll(true)}
                    className="mt-1 min-h-11 w-full text-sm font-semibold text-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-400"
                >
                    {rows.length - visible.length} oyuncu daha
                </button>
            )}
            {open && <BreakSheet matches={matches} photos={photos} onClose={() => setOpen(false)} />}
        </section>
    );
};

export default NationalMatches;
