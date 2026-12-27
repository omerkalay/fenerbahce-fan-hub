import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useStreaks } from '../../hooks/useStreaks';
import type { Streak } from '../../types';
import BottomSheet from '../BottomSheet';
import { MeetingRow } from '../PastMeetingList';

const KIND: Record<Streak['kind'], string> = {
    wins: 'galibiyet serisi',
    unbeaten: 'yenilmezlik serisi',
    cleanSheets: 'gol yememe serisi',
    scoring: 'gol atma serisi'
};
const SCOPE: Record<Streak['scope'], string> = {
    all: '',
    league: 'Ligde',
    leagueHome: 'Ligde iç sahada',
    leagueAway: 'Ligde deplasmanda',
    europe: 'Avrupa’da',
    europeHome: 'Avrupa’da iç sahada',
    europeAway: 'Avrupa’da deplasmanda'
};

const titleOf = ({ kind, scope }: Streak) => {
    const title = `${SCOPE[scope]} ${KIND[kind]}`.trim();
    return title.charAt(0).toLocaleUpperCase('tr-TR') + title.slice(1);
};

const describeMatches = ({ scope, matches }: Streak) => {
    if (scope !== 'all') return null;
    const league = matches.filter((match) => match.league === 'tur.1').length;
    return [league > 0 && `${league} lig`, matches.length > league && `${matches.length - league} Avrupa`].filter(Boolean).join(', ');
};

const describeBest = ({ best, matches }: Streak) => {
    if (matches.length >= best.length) return 'En uzun serimiz bu';
    const years = best.fromYear === best.toYear ? best.toYear : `${best.fromYear}-${best.toYear}`;
    return `En uzunu ${best.length} maç, ${years}`;
};

const StreakRow = ({ streak, onOpen }: { streak: Streak; onOpen: () => void }) => {
    const count = streak.matches.length;
    const isBest = count >= streak.best.length;
    const split = describeMatches(streak);
    return (
        <li className="border-b border-white/5 last:border-0">
            <button type="button" aria-haspopup="dialog" onClick={onOpen} className="flex w-full items-center gap-3 py-3.5 text-left">
                <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                        <span className="text-[15px] font-semibold text-[var(--app-text)]">{titleOf(streak)}</span>
                        <span className="shrink-0 text-[13px] text-[var(--app-muted)]">
                            <b className={`text-lg tabular-nums ${isBest ? 'text-yellow-400' : 'text-[var(--app-text)]'}`}>{count}</b> maç
                        </span>
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[var(--app-wash-strong)]" aria-hidden="true">
                        <span className={`block h-full rounded-full ${isBest ? 'bg-yellow-400' : 'bg-slate-400'}`} style={{ width: `${Math.min(1, count / streak.best.length) * 100}%` }} />
                    </span>
                    <span className="mt-1.5 flex justify-between gap-2 text-[13px] text-[var(--app-muted)]">
                        <span>{describeBest(streak)}</span>
                        {split && <span className="shrink-0">{split}</span>}
                    </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
        </li>
    );
};

/** Streaks that are still running, each opening its matches. */
const StreakList = () => {
    const data = useStreaks();
    const [open, setOpen] = useState<Streak | null>(null);
    if (!data || data.streaks.length === 0) return null;

    return (
        <section className="page-section" aria-label="Seriler">
            <h3 className="text-base font-bold text-white">Seriler</h3>
            <p className="mt-0.5 text-[13px] text-slate-500">Lig ve Avrupa, {data.sinceYear}’dan beri</p>
            <ul className="mt-1">
                {data.streaks.map((streak) => <StreakRow key={`${streak.kind}-${streak.scope}`} streak={streak} onOpen={() => setOpen(streak)} />)}
            </ul>
            {open && (
                <BottomSheet title={titleOf(open)} subtitle={`${open.matches.length} maç`} onClose={() => setOpen(null)}>
                    <ul className="px-5">
                        {open.matches.map((match) => <MeetingRow key={match.id} match={match} />)}
                    </ul>
                </BottomSheet>
            )}
        </section>
    );
};

export default StreakList;
