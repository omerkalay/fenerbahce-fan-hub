import type { CountryPoints, CountryPointsRow } from '../../types';
import { localizeTeamName } from '../../utils/localize';
import { FENERBAHCE_ESPN_ID } from '../../utils/uefaTies';
import TeamButton from '../clubs/TeamButton';
import UefaTeamCrest from '../UefaTeamCrest';

const TURKEY = 'tur';
const NEIGHBOURS = 3;

const COUNTRY_NAMES: Record<string, string> = {
    eng: 'İngiltere', ita: 'İtalya', esp: 'İspanya', ger: 'Almanya', fra: 'Fransa', por: 'Portekiz',
    bel: 'Belçika', ned: 'Hollanda', tur: 'Türkiye', gre: 'Yunanistan', cze: 'Çekya', pol: 'Polonya',
    den: 'Danimarka', nor: 'Norveç', cyp: 'Kıbrıs', sui: 'İsviçre', aut: 'Avusturya', hun: 'Macaristan',
    sco: 'İskoçya', cro: 'Hırvatistan', swe: 'İsveç', rou: 'Romanya', ukr: 'Ukrayna', aze: 'Azerbaycan',
    isr: 'İsrail', svn: 'Slovenya', bul: 'Bulgaristan', svk: 'Slovakya', srb: 'Sırbistan'
};

const countryName = (code: string) => COUNTRY_NAMES[code] ?? code.toLocaleUpperCase('tr-TR');
const formatPoints = (value: number, minimumFractionDigits = 3) => (
    value.toLocaleString('tr-TR', { minimumFractionDigits, maximumFractionDigits: 3 })
);

const describeGaps = (own: CountryPointsRow, above?: CountryPointsRow, below?: CountryPointsRow) => [
    above && `${countryName(above.code)} ${formatPoints(above.total - own.total)} puan önde`,
    below && `${countryName(below.code)} ${formatPoints(own.total - below.total)} puan geride`
].filter(Boolean).join(', ');

const CountryRow = ({ row }: { row: CountryPointsRow }) => {
    const isOwn = row.code === TURKEY;
    return (
        <li className={`flex min-h-11 items-center gap-2 border-t border-[var(--app-border)] text-[15px] ${isOwn ? 'font-bold text-yellow-400' : 'text-slate-200'}`}>
            <span className={`w-5 shrink-0 text-right text-[13px] tabular-nums ${isOwn ? '' : 'text-slate-400'}`}>{row.rank}</span>
            <img
                src={`https://a.espncdn.com/i/teamlogos/countries/500/${row.code}.png`}
                alt=""
                className="h-5 w-5 shrink-0 object-contain"
                onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
            />
            <span className="min-w-0 flex-1 truncate">{countryName(row.code)}</span>
            <span className="w-14 shrink-0 text-right text-[13px] font-normal tabular-nums text-slate-400">+{formatPoints(row.season)}</span>
            <span className={`w-14 shrink-0 text-right tabular-nums ${isOwn ? '' : 'font-semibold text-white'}`}>{formatPoints(row.total)}</span>
        </li>
    );
};

/** Where Türkiye stands in the UEFA country ranking, and which clubs brought the points. */
const CountryPointsView = ({ points }: { points: CountryPoints }) => {
    const { ranking, clubs = [] } = points;
    const index = ranking.findIndex((row) => row.code === TURKEY);
    const own = ranking[index];
    if (!own) return null;
    const start = Math.max(0, Math.min(index - NEIGHBOURS, ranking.length - NEIGHBOURS * 2 - 1));

    return (
        <div className="pb-4">
            <section className="px-4 pt-5" aria-label="Ülke sıralaması">
                <h3 className="text-xl font-bold text-white">Türkiye {own.rank}. sırada</h3>
                <p className="mt-1 text-[13px] leading-5 text-slate-400">
                    {describeGaps(own, ranking[index - 1], ranking[index + 1])}.
                    {own.clubs > 0 && (
                        <span className="block">Bir galibiyet {formatPoints(2 / own.clubs, 1)}, bir beraberlik {formatPoints(1 / own.clubs, 1)} puan.</span>
                    )}
                </p>
                <p className="mt-4 flex justify-end gap-2 pb-1.5 text-xs text-slate-400" aria-hidden="true">
                    <span className="w-14 text-right">Bu sezon</span>
                    <span className="w-14 text-right">5 sezon</span>
                </p>
                <ol>
                    {ranking.slice(start, start + NEIGHBOURS * 2 + 1).map((row) => <CountryRow key={row.code} row={row} />)}
                </ol>
            </section>
            {clubs.length > 0 && (
                <section className="mt-4 border-t border-[var(--app-border)] px-4 pt-5" aria-label="Puanı kim getirdi?">
                    <h3 className="text-base font-bold text-white">Puanı kim getirdi?</h3>
                    <p className="mb-3 mt-0.5 text-[13px] text-slate-400">
                        Bu sezon Avrupa’da toplanan puan{clubs.length > 1 && `, ${clubs.length} takıma bölünür`}
                    </p>
                    <ul>
                        {clubs.map((club) => {
                            const isOwn = club.id === FENERBAHCE_ESPN_ID;
                            const name = localizeTeamName(club.name);
                            return (
                                <li key={club.id} className={`border-t border-[var(--app-border)] text-[15px] ${isOwn ? 'font-bold text-yellow-400' : 'text-slate-200'}`}>
                                    <TeamButton teamId={club.id} className="flex min-h-[2.6875rem] w-full items-center gap-3 text-left">
                                        <UefaTeamCrest team={{ id: club.id, name, shortName: name, logo: null }} className="h-6 w-6" />
                                        <span className="min-w-0 flex-1 truncate">{name}</span>
                                        <span className="shrink-0 text-[13px] font-normal text-slate-400">{club.played} maç</span>
                                        <span className={`w-14 shrink-0 text-right font-bold tabular-nums ${isOwn ? '' : 'text-white'}`}>{formatPoints(club.points, 1)}</span>
                                    </TeamButton>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}
        </div>
    );
};

export default CountryPointsView;
