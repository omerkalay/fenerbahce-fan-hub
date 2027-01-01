import { useEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { useRankingPhotos } from '../hooks/useRankingPhotos';
import { useTransfers } from '../hooks/useTransfers';
import { useTransferWindows } from '../hooks/useTransferWindows';
import { useTurkishDay } from '../hooks/useTurkishDay';
import { fetchPlayerDirectory } from '../services/api';
import type { Player, SeasonState, Transfer, TransferWindow } from '../types';
import { localizeTeamName } from '../utils/localize';
import { localizePlayerName } from '../utils/playerDisplay';
import { describePosition } from '../utils/playerPosition';
import { formatSeasonLabel } from '../utils/seasons';
import { describePeriod, findOpenPeriod, getTransferSeason, listSeasonTransfers } from '../utils/transfers';
import { listClosingDays } from '../utils/transferWindows';
import { buildEspnTeamLogoUrl } from '../utils/uefaTeamCrest';
import BottomSheet from './BottomSheet';
import ClosingDayList from './ClosingDayList';
import PlayerButton from './player/PlayerButton';
import SectionTabs from './SectionTabs';
import TeamLogo from './TeamLogo';
import PlayerAvatar from './statistics/PlayerAvatar';

const TITLE = 'Transferler';
const SHOWN_ON_PAGE = 3;
type Tab = Transfer['kind'] | 'closing';
const TABS: Array<{ id: Tab; label: string }> = [{ id: 'in', label: 'Gelenler' }, { id: 'out', label: 'Gidenler' }];
const CLOSING_TAB: { id: Tab; label: string } = { id: 'closing', label: 'Kapanış günleri' };
const WINDOWS: Array<{ id: TransferWindow; label: string }> = [{ id: 'winter', label: 'Ara transfer' }, { id: 'summer', label: 'Yaz' }];

const TransferRow = ({ transfer, photo, lead }: { transfer: Transfer; photo?: string | null; lead: string | null }) => {
    const club = transfer.clubName ? localizeTeamName(transfer.clubName) : null;
    const note = [lead, club, transfer.isLoanReturn ? 'Kiralıktan döndü' : null].filter(Boolean).join(' · ');
    return (
        <li className="border-b border-white/5 last:border-0">
            <PlayerButton
                name={transfer.name}
                playerId={transfer.playerId}
                club={transfer.kind === 'out' ? { teamId: transfer.clubId, playerId: transfer.espnId, photo } : undefined}
                className="flex w-full items-center gap-3 py-2.5"
            >
                <PlayerAvatar name={transfer.name} photo={photo} />
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[var(--app-text)]">{localizePlayerName(transfer.name)}</span>
                    <span className="block truncate text-xs text-[var(--app-muted)]">{note}</span>
                </span>
                {club && transfer.clubId && (
                    <TeamLogo teamId={null} name={club} logoUrl={buildEspnTeamLogoUrl(transfer.clubId)} wrapperClassName="h-7 w-7 shrink-0" />
                )}
            </PlayerButton>
        </li>
    );
};

interface TransfersProps {
    seasonState: SeasonState;
    /** 'home' shows only the open window, 'season' the whole season once the home screen no longer has it. */
    place: 'home' | 'season';
}

/** Who joined and who left. On the home screen while a transfer window is open, in İstatistikler afterwards. */
const Transfers = ({ seasonState, place }: TransfersProps) => {
    const moves = useTransfers();
    const now = useTurkishDay();
    const countries = useTransferWindows();
    const findPhoto = useRankingPhotos();
    const [directory, setDirectory] = useState<Player[]>([]);
    const [open, setOpen] = useState(false);
    const [tab, setTab] = useState<Tab>('in');
    const areaRef = useRef<HTMLDivElement>(null);

    const period = findOpenPeriod(now, seasonState, countries);
    const seasonStartYear = period?.seasonStartYear ?? getTransferSeason(now);
    const transfers = listSeasonTransfers(moves, seasonStartYear);
    const current = period ? transfers.filter((transfer) => transfer.window === period.window) : transfers;
    const closingDays = listClosingDays(countries, now);
    const canOpen = transfers.length > 0 || closingDays !== null;
    const isHome = place === 'home';
    const visible = moves !== null && (isHome ? Boolean(period) : !period && canOpen);

    useEffect(() => {
        if (!visible) return;
        let active = true;
        fetchPlayerDirectory().then((players) => active && setDirectory(players), () => undefined);
        return () => {
            active = false;
        };
    }, [visible]);

    if (!visible) return null;

    const photoOf = ({ playerId, espnId }: Transfer) => (
        directory.find((player) => player.id === playerId)?.photo ?? (espnId ? findPhoto(espnId) : null)
    );
    const count = (kind: Transfer['kind']) => transfers.filter((transfer) => transfer.kind === kind).length;
    const totals = `${count('in')} gelen, ${count('out')} giden`;
    const rows = current.slice(0, SHOWN_ON_PAGE);

    const heading = (
        <span>
            <span role="heading" aria-level={3} className="block text-base font-bold text-white">{TITLE}</span>
            <span className="block text-xs text-slate-400">{isHome && period ? describePeriod(period, now, countries) : `${formatSeasonLabel(seasonStartYear)}, ${totals}`}</span>
        </span>
    );

    const renderTab = (kind: Tab) => {
        if (kind === 'closing') return closingDays && <ClosingDayList days={closingDays} />;
        const listed = transfers.filter((transfer) => transfer.kind === kind);
        const groups = WINDOWS.map(({ id, label }) => ({ label, items: listed.filter((transfer) => transfer.window === id) }))
            .filter(({ items }) => items.length > 0);
        if (groups.length === 0) return <p className="py-6 text-center text-sm text-[var(--app-muted)]">{kind === 'in' ? 'Gelen yok' : 'Giden yok'}</p>;
        return groups.map(({ label, items }) => (
            <section key={label} className="pt-3">
                <h3 className="text-xs text-[var(--app-muted)]">{label}</h3>
                <ul>
                    {items.map((transfer) => (
                        <TransferRow
                            key={`${transfer.name}-${transfer.at ?? 0}`}
                            transfer={transfer}
                            photo={photoOf(transfer)}
                            // Three parts would not fit on a phone.
                            lead={transfer.position && !transfer.isLoanReturn ? describePosition({ role: transfer.role as Player['role'], position: transfer.position }) : null}
                        />
                    ))}
                </ul>
            </section>
        ));
    };

    return (
        <section className="page-section" aria-label={TITLE}>
            {canOpen ? (
                <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label="Bütün transferleri aç"
                    onClick={() => setOpen(true)}
                    className="flex w-full items-start justify-between gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400"
                >
                    {heading}
                    <Maximize2 className="mt-1 h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden="true" />
                </button>
            ) : heading}
            {rows.length > 0 ? (
                <ul className="mt-1.5">
                    {rows.map((transfer) => (
                        <TransferRow
                            key={`${transfer.kind}-${transfer.name}`}
                            transfer={transfer}
                            photo={photoOf(transfer)}
                            lead={transfer.kind === 'in' ? 'Geldi' : 'Gitti'}
                        />
                    ))}
                </ul>
            ) : <p className="mt-2 text-sm text-slate-300">Henüz gelen ya da giden yok.</p>}
            {open && (
                <BottomSheet title={TITLE} subtitle={`${formatSeasonLabel(seasonStartYear)}, ${totals}`} onClose={() => setOpen(false)}>
                    <div ref={areaRef} className="px-5 pt-1">
                        <SectionTabs areaRef={areaRef} label="Transfer listesi" tabs={closingDays ? [...TABS, CLOSING_TAB] : TABS} value={tab === 'closing' && !closingDays ? 'in' : tab} onChange={setTab} renderTab={renderTab} />
                    </div>
                </BottomSheet>
            )}
        </section>
    );
};

export default Transfers;
