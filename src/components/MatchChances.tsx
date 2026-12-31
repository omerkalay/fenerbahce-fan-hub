import { useEffect, useState } from 'react';
import { fetchLeagueFixtures } from '../services/api';
import { calculateMatchChances, toWholePercentages, type MatchVenue } from '../utils/matchChances';
import { getCurrentSeasonStartYear } from '../utils/seasons';

interface MatchChancesProps {
    /** The competition both clubs' goals are counted in, not always the one of the match. */
    league?: string | null;
    opponentId?: string | null;
    opponentName: string;
    venue: MatchVenue;
    /** A draw does not end such a match, so the chances say what they are for. */
    isKnockout?: boolean;
}

const BAR = ['bg-yellow-400', 'bg-slate-600', 'bg-slate-400'];
const ALIGN = ['', 'items-center', 'items-end'];

/** How likely each result of the next match is, counted on the phone from real results. */
const MatchChances = ({ league, opponentId, opponentName, venue, isKnockout = false }: MatchChancesProps) => {
    const [chances, setChances] = useState<[number, number, number] | null>(null);

    useEffect(() => {
        if (!league || !opponentId) return;
        let active = true;
        const season = getCurrentSeasonStartYear();
        Promise.all([fetchLeagueFixtures(season, league), fetchLeagueFixtures(season - 1, league)]).then(([matches, previous]) => {
            const result = matches && previous && calculateMatchChances(league, matches, previous, String(opponentId), venue);
            if (active) setChances(result ? toWholePercentages(result) : null);
        }, () => undefined);
        return () => { active = false; };
    }, [league, opponentId, venue]);

    if (!chances) return null;
    const labels = ['Kazanırız', 'Berabere', `${opponentName} kazanır`];
    return (
        <section aria-label="Kim ağır basıyor?">
            <h3 className="text-base font-bold text-[var(--app-text)]">Kim ağır basıyor?</h3>
            <div className="mt-2.5 flex h-1.5 gap-1" aria-hidden="true">
                {chances.map((chance, index) => <span key={labels[index]} className={`rounded-full ${BAR[index]}`} style={{ flex: chance }} />)}
            </div>
            <dl className="mt-2 flex justify-between gap-3">
                {chances.map((chance, index) => (
                    <div key={labels[index]} className={`flex min-w-0 flex-col-reverse justify-end ${ALIGN[index]}`}>
                        <dt className="text-xs text-[var(--app-muted)]">{labels[index]}</dt>
                        <dd className={`text-sm font-bold tabular-nums ${index === 0 ? 'text-yellow-400' : 'text-[var(--app-text)]'}`}>%{chance}</dd>
                    </div>
                ))}
            </dl>
            {isKnockout && <p className="mt-2 text-xs text-[var(--app-muted)]">90 dakika sonucu</p>}
        </section>
    );
};

export default MatchChances;
