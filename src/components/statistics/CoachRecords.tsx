import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useCoaches } from '../../hooks/useCoaches';
import { useShowMore } from '../../hooks/useShowMore';
import type { CoachRecord } from '../../types';
import BottomSheet from '../BottomSheet';
import { MeetingRow } from '../PastMeetingList';
import ShowMoreButton from '../ShowMoreButton';

const COLLAPSED_COUNT = 3;

const pointsOf = ({ wins, draws, matches }: CoachRecord) => (3 * wins + draws) / matches.length;
const formatPoints = (points: number) => points.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatMonth = (day: string) => new Date(day).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const describeTime = ({ start, end, isInterim }: CoachRecord) => {
    const from = formatMonth(start);
    const to = end ? formatMonth(end) : 'bugün';
    return `${from === to ? from : `${from} - ${to}`}${isInterim ? ', geçici' : ''}`;
};

const CoachRow = ({ coach, onOpen }: { coach: CoachRecord; onOpen: () => void }) => {
    const points = pointsOf(coach);
    const isCurrent = !coach.end;
    return (
        <li className="border-b border-white/5 last:border-0">
            <button type="button" aria-haspopup="dialog" onClick={onOpen} className="flex w-full items-center gap-3 py-3.5 text-left">
                <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-[var(--app-text)]">{coach.name}</span>
                        <span className={`shrink-0 text-sm font-bold tabular-nums ${isCurrent ? 'text-yellow-400' : 'text-[var(--app-text)]'}`}>{formatPoints(points)}</span>
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[var(--app-wash-strong)]" aria-hidden="true">
                        <span className={`block h-full rounded-full ${isCurrent ? 'bg-yellow-400' : 'bg-slate-400'}`} style={{ width: `${points / 3 * 100}%` }} />
                    </span>
                    <span className="mt-1.5 flex justify-between gap-2 text-xs text-[var(--app-muted)]">
                        <span className="min-w-0">{describeTime(coach)}</span>
                        <span className="shrink-0">{coach.matches.length} maç, {coach.wins} galibiyet</span>
                    </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
        </li>
    );
};

/** What each coach took per match, each opening the matches. */
const CoachRecords = () => {
    const coaches = useCoaches();
    const showMore = useShowMore();
    const [open, setOpen] = useState<CoachRecord | null>(null);
    if (coaches.length === 0) return null;

    return (
        <section className="page-section" aria-label="Hocaların Karnesi">
            <h3 className="text-base font-bold text-white">Hocaların Karnesi</h3>
            <p className="mt-0.5 text-xs text-slate-400">Maç başına puan, lig ve Avrupa</p>
            <ul className="mt-1">
                {coaches.slice(0, showMore.expanded ? undefined : COLLAPSED_COUNT).map((coach) => (
                    <CoachRow key={coach.start} coach={coach} onOpen={() => setOpen(coach)} />
                ))}
            </ul>
            {coaches.length > COLLAPSED_COUNT && <ShowMoreButton {...showMore} />}
            {open && (
                <BottomSheet title={open.name} subtitle={`${open.wins} galibiyet, ${open.draws} beraberlik, ${open.losses} mağlubiyet`} onClose={() => setOpen(null)}>
                    <ul className="px-5">
                        {open.matches.map((match) => <MeetingRow key={match.id} match={match} />)}
                    </ul>
                </BottomSheet>
            )}
        </section>
    );
};

export default CoachRecords;
