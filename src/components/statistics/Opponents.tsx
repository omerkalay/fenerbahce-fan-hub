import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useClubCards } from '../../contexts/clubCardsContextDef';
import { useOpponents } from '../../hooks/useOpponents';
import type { OpponentRecord } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { countMatches, matchesClubSearch, sortOpponents, totalRecord } from '../../utils/opponentRecords';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import BottomSheet from '../BottomSheet';
import PlayerSearchField from '../PlayerSearchField';
import RecordBar from '../RecordBar';
import TeamLogo from '../TeamLogo';

const SHOWN_ON_PAGE = 3;
const TITLE = 'Rakiplerimiz';

const OpponentRow = ({ opponent }: { opponent: OpponentRecord }) => {
    const openCard = useClubCards();
    const record = totalRecord(opponent);
    const name = localizeTeamName(opponent.name);
    return (
        <li className="border-b border-white/5 last:border-0">
            <button type="button" aria-haspopup="dialog" onClick={() => openCard?.({ kind: 'meetings', opponent })} className="flex w-full items-center gap-3 py-3 text-left">
                <TeamLogo teamId={null} name={name} logoUrl={buildEspnTeamLogoUrl(opponent.id)} wrapperClassName="h-8 w-8 shrink-0" />
                <span className="min-w-0 flex-1">
                    <span className="mb-1.5 flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-white">{name}</span>
                        <span className="shrink-0 text-xs text-slate-400">{countMatches(record)} maç, {record.won} galibiyet</span>
                    </span>
                    <RecordBar {...record} />
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
        </li>
    );
};

/** Our record against every club since 2016/17; the window behind the three rivals has them all. */
const Opponents = () => {
    const clubs = useOpponents();
    const sorted = useMemo(() => sortOpponents(clubs), [clubs]);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [search, setSearch] = useState('');
    if (sorted.length === 0) return null;

    const matchCount = sorted.reduce((sum, club) => sum + countMatches(totalRecord(club)), 0);
    const subtitle = `2016’dan beri ${sorted.length} takım, ${matchCount} maç`;
    const found = sorted.filter((club) => matchesClubSearch(club, search));
    return (
        <section className="page-section" aria-label={TITLE}>
            <h3 className="text-base font-bold text-white">{TITLE}</h3>
            <p className="mt-0.5 text-xs text-slate-400">{subtitle}, lig ve Avrupa</p>
            <ul className="mt-1">
                {sorted.slice(0, SHOWN_ON_PAGE).map((club) => <OpponentRow key={club.id} opponent={club} />)}
            </ul>
            {sorted.length > SHOWN_ON_PAGE && (
                <button type="button" aria-haspopup="dialog" onClick={() => { setSearch(''); setSheetOpen(true); }} className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-white/5 text-xs text-slate-400 transition-colors hover:text-slate-300">
                    Daha Fazla
                    <ChevronRight size={14} aria-hidden="true" />
                </button>
            )}
            {sheetOpen && (
                <BottomSheet title={TITLE} subtitle={subtitle} onClose={() => setSheetOpen(false)}>
                    <PlayerSearchField value={search} onChange={setSearch} label="Takım ara" placeholder="Takım ara" />
                    {found.length > 0
                        ? <ul className="px-5">{found.map((club) => <OpponentRow key={club.id} opponent={club} />)}</ul>
                        : <p className="py-6 text-center text-sm text-[var(--app-muted)]">Takım bulunamadı</p>}
                </BottomSheet>
            )}
        </section>
    );
};

export default Opponents;
