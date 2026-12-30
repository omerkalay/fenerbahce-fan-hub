import { useEffect, useState } from 'react';
import { useShowMore } from '../../hooks/useShowMore';
import { FENERBAHCE_ESPN_ID, fetchLeagueResults } from '../../services/api';
import { comparePoints, pairFixtures, type FixturePair } from '../../utils/sameFixtures';
import { localizeTeamName } from '../../utils/localize';
import { formatSeasonLabel, getCurrentSeasonStartYear } from '../../utils/seasons';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import TeamButton from '../clubs/TeamButton';
import ShowMoreButton from '../ShowMoreButton';
import TeamLogo from '../TeamLogo';

const COLLAPSED_COUNT = 3;
const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem_2.5rem] items-center';

const formatScore = ({ isHome, own, other }: FixturePair['now']) => (isHome ? `${own}-${other}` : `${other}-${own}`);

const PairRow = ({ pair: { now, before, change } }: { pair: FixturePair }) => {
    const name = localizeTeamName(now.opponentName);
    return (
        <li className={`${COLUMNS} border-b border-white/5 py-2.5 text-sm tabular-nums last:border-0`}>
            <TeamButton teamId={now.opponentId} className="flex min-w-0 items-center gap-3 text-left">
                <TeamLogo teamId={null} name={name} logoUrl={buildEspnTeamLogoUrl(now.opponentId)} wrapperClassName="h-7 w-7 shrink-0" />
                <span className="min-w-0">
                    <span className="block truncate font-semibold text-white">{name}</span>
                    <span className="block text-xs text-slate-400">{now.isHome ? 'İç saha' : 'Deplasman'}</span>
                </span>
            </TeamButton>
            <span className="text-center text-slate-400">{formatScore(before)}</span>
            <b className="text-center text-white">{formatScore(now)}</b>
            <b className={`text-right ${change > 0 ? 'text-emerald-400' : change < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                {change > 0 ? '+' : change < 0 ? '−' : ''}{Math.abs(change)}
            </b>
        </li>
    );
};

/** This season's league matches next to the same ones, home or away, of last season. */
const SameFixtures = () => {
    const season = getCurrentSeasonStartYear();
    const [pairs, setPairs] = useState<FixturePair[]>([]);
    const showMore = useShowMore();

    useEffect(() => {
        let cancelled = false;
        Promise.all([season, season - 1].map((year) => fetchLeagueResults(FENERBAHCE_ESPN_ID, year)))
            .then(([now, before]) => { if (!cancelled) setPairs(pairFixtures(now, before)); })
            // Puan Yarışı right above reads the same lists and already says so.
            .catch(() => { if (!cancelled) setPairs([]); });
        return () => { cancelled = true; };
    }, [season]);

    if (pairs.length === 0) return null;
    const { now, before } = comparePoints(pairs);
    const gap = now - before;

    return (
        <section className="page-section" aria-label="Geçen Sezon Aynı Maçlar">
            <h3 className="text-base font-bold text-white">Geçen Sezon Aynı Maçlar</h3>
            <p className="mt-2 text-sm font-semibold text-white">
                {gap === 0 ? 'Puanlar eşit' : `${Math.abs(gap)} puan ${gap < 0 ? 'gerideyiz' : 'öndeyiz'}`}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">Aynı {pairs.length} maçtan bu sezon {now}, geçen sezon {before} puan</p>
            <div className={`${COLUMNS} mt-3 border-b border-white/10 pb-2 text-center text-xs text-slate-400`} aria-hidden="true">
                <span /><span>{formatSeasonLabel(season - 1)}</span><span>Bu sezon</span><span className="text-right">Puan</span>
            </div>
            <ul>
                {(showMore.expanded ? pairs : pairs.slice(0, COLLAPSED_COUNT)).map((pair) => <PairRow key={pair.now.id} pair={pair} />)}
            </ul>
            {pairs.length > COLLAPSED_COUNT && <ShowMoreButton {...showMore} />}
        </section>
    );
};

export default SameFixtures;
