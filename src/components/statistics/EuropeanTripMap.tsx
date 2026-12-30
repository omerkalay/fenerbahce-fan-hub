import { useState, type MouseEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import europeMap from '../../assets/europe-map.svg';
import { useEuropeanTrips } from '../../hooks/useEuropeanTrips';
import type { EuropeanTripCity, PastMeeting } from '../../types';
import { EUROPE_MAP, toMapPoint } from '../../utils/europeMap';
import { localizeTeamName } from '../../utils/localize';
import { buildEspnTeamLogoUrl } from '../../utils/uefaTeamCrest';
import TeamButton from '../clubs/TeamButton';
import TeamLogo from '../TeamLogo';

const WON = '#facc15';
const NOT_WON = '#94a3b8';

const isWin = (match: PastMeeting) => match.fenerbahceScore > match.opponentScore;
const hasWin = (city: EuropeanTripCity) => city.matches.some(isWin);

const formatDate = (value: string) => new Date(value).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

const TripRow = ({ match }: { match: PastMeeting }) => {
    const name = localizeTeamName(match.opponentName);
    const tone = isWin(match) ? 'text-emerald-400' : match.fenerbahceScore < match.opponentScore ? 'text-rose-400' : 'text-white';
    return (
        <li className="flex items-center gap-3 border-b border-white/5 py-2.5 last:border-0">
            <TeamButton teamId={match.opponentId} matchDate={new Date(match.date).getTime()} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <TeamLogo teamId={null} name={name} logoUrl={buildEspnTeamLogoUrl(match.opponentId)} wrapperClassName="h-7 w-7 shrink-0" />
                <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-white">{name}</span>
                    <span className="block text-xs text-slate-400">{formatDate(match.date)}</span>
                </span>
            </TeamButton>
            <b className={`shrink-0 text-sm tabular-nums ${tone}`}>{match.opponentScore} - {match.fenerbahceScore}</b>
        </li>
    );
};

/** Where our European away matches took us; the picked city lists its matches. */
const EuropeanTripMap = () => {
    const trips = useEuropeanTrips();
    const [picked, setPicked] = useState(0);
    if (!trips || trips.cities.length === 0) return null;

    // Newest city first, so the map opens on the last trip.
    const { cities } = trips;
    const index = Math.min(picked, cities.length - 1);
    const city = cities[index];
    const points = cities.map(toMapPoint);
    const matchCount = cities.reduce((sum, { matches }) => sum + matches.length, 0);
    const wonCount = cities.filter(hasWin).length;

    // The dots are smaller than a finger, so a tap anywhere picks the closest one.
    const pickNearest = ({ currentTarget, clientX, clientY }: MouseEvent<SVGSVGElement>) => {
        const box = currentTarget.getBoundingClientRect();
        const x = ((clientX - box.left) / box.width) * EUROPE_MAP.width;
        const y = ((clientY - box.top) / box.height) * EUROPE_MAP.height;
        const distances = points.map((point) => Math.hypot(point.x - x, point.y - y));
        setPicked(distances.indexOf(Math.min(...distances)));
    };

    return (
        <section className="page-section" aria-label="Avrupa Deplasmanları">
            <h3 className="text-base font-bold text-white">Avrupa Deplasmanları</h3>
            <p className="mt-0.5 text-xs text-slate-400">{trips.sinceYear}’dan beri {cities.length} şehirde {matchCount} maç</p>
            <div className="mx-auto mt-3 max-w-[560px]">
                <div className="relative overflow-hidden rounded-xl bg-white/[0.02]">
                    <img src={europeMap} alt="" className="block w-full" width={EUROPE_MAP.width} height={EUROPE_MAP.height} />
                    <svg
                        viewBox={`0 0 ${EUROPE_MAP.width} ${EUROPE_MAP.height}`}
                        className="absolute inset-0 h-full w-full cursor-pointer"
                        onClick={pickNearest}
                        role="img"
                        aria-label={`${cities.length} şehrin ${wonCount} tanesinde kazandık`}
                    >
                        {cities.map((item, order) => order !== index && (
                            <circle key={item.name} cx={points[order].x} cy={points[order].y} r={3.6} fill={hasWin(item) ? WON : NOT_WON} stroke="var(--app-surface)" />
                        ))}
                        <circle cx={points[index].x} cy={points[index].y} r={8} fill="none" stroke="var(--app-text)" strokeWidth={1.5} />
                        <circle cx={points[index].x} cy={points[index].y} r={4.6} fill={hasWin(city) ? WON : NOT_WON} />
                    </svg>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-300">
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-yellow-400" />Kazandığımız {wonCount} şehir</span>
                    <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-slate-400" />Kazanamadığımız {cities.length - wonCount}</span>
                </div>
                <div className="mt-2 flex items-center border-b border-white/5">
                    <button type="button" className="icon-button -ml-3" aria-label="Önceki şehir" disabled={index === 0} onClick={() => setPicked(index - 1)}>
                        <ChevronLeft className={`h-5 w-5 ${index === 0 ? 'opacity-30' : ''}`} aria-hidden="true" />
                    </button>
                    <h4 className="min-w-0 flex-1 truncate text-center text-sm font-bold text-white" aria-live="polite">{city.name}</h4>
                    <button type="button" className="icon-button -mr-3" aria-label="Sonraki şehir" disabled={index === cities.length - 1} onClick={() => setPicked(index + 1)}>
                        <ChevronRight className={`h-5 w-5 ${index === cities.length - 1 ? 'opacity-30' : ''}`} aria-hidden="true" />
                    </button>
                </div>
                <ul>{city.matches.map((match) => <TripRow key={match.id} match={match} />)}</ul>
            </div>
        </section>
    );
};

export default EuropeanTripMap;
