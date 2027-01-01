import { useState } from 'react';
import { ChevronRight, ClipboardList } from 'lucide-react';
import { PITCH_SVG } from '../data/formations';
import { describeCorrect, type XiOutcome, type XiOutcomePlayer } from '../utils/xiOutcome';
import BottomSheet from './BottomSheet';
import PlayerImage from './PlayerImage';

// The sheet shows the pitch a little lower than it is drawn.
const LOW_PITCH = PITCH_SVG.replace('viewBox', 'preserveAspectRatio%3D%22none%22%20viewBox');

const pointsTone = (points: number) => (points > 0 ? 'text-yellow-400' : 'text-slate-400');

const Face = ({ player, className }: { player: XiOutcomePlayer; className: string }) => (
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-800 text-xs font-bold text-white ${className} ${player.started ? '' : 'opacity-35 grayscale'}`}>
        <PlayerImage
            src={player.photo}
            alt=""
            className="h-full w-full object-cover"
            fallback={player.number ?? player.shortName.slice(0, 1).toLocaleUpperCase('tr')}
        />
    </span>
);

const XiOutcomeSheet = ({ outcome, subtitle, onClose }: { outcome: XiOutcome; subtitle: string; onClose: () => void }) => (
    <BottomSheet title="İlk 11 tahminin" subtitle={subtitle} onClose={onClose}>
        <div className="flex items-baseline justify-between gap-3 px-5 pb-3">
            <p className="text-sm text-slate-300">{describeCorrect(outcome.correct)}</p>
            <p className={`shrink-0 text-sm font-bold ${pointsTone(outcome.points)}`}>+{outcome.points} puan</p>
        </div>
        <ul className="relative aspect-[68/73] w-full overflow-hidden large:aspect-[68/80]">
            <img src={LOW_PITCH} alt="" className="absolute inset-0 h-full w-full" />
            {outcome.picks.map((player) => (
                <li
                    key={player.id}
                    className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center [text-shadow:0_1px_3px_rgb(0_0_0/0.9)]"
                    style={{ left: `${player.left}%`, top: `${player.top}%` }}
                >
                    <Face player={player} className="h-9 w-9" />
                    <span className={`mt-0.5 whitespace-nowrap text-xs font-semibold leading-4 ${player.started ? 'text-white' : 'text-white/60 line-through'}`}>
                        {player.shortName}
                    </span>
                    {!player.started && <span className="sr-only">başlamadı</span>}
                    {player.percent !== null && <span className="text-xs leading-3 tabular-nums text-white/80">%{player.percent}</span>}
                </li>
            ))}
        </ul>
        {outcome.missed.length > 0 && (
            <>
                <p className="px-5 pt-3 text-xs text-slate-400">Başladı, sende yoktu</p>
                <ul className="px-5 pt-1">
                    {outcome.missed.map((player) => (
                        <li key={player.id ?? player.name} className="flex items-center gap-3 border-t border-white/5 py-2 first:border-t-0">
                            <Face player={player} className="h-9 w-9" />
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{player.name}</span>
                            {player.percent !== null && <span className="text-sm font-bold tabular-nums text-slate-300">%{player.percent}</span>}
                        </li>
                    ))}
                </ul>
            </>
        )}
    </BottomSheet>
);

interface XiOutcomeCardProps {
    title: string;
    /** The match, such as "Fenerbahçe - Trabzonspor". */
    subtitle: string;
    correct: number;
    points: number;
    /** Null while the faces are not known; the card then only has its numbers. */
    outcome: XiOutcome | null;
    footer?: string;
}

/** How the fan's eleven did against the official one; a tap shows it on the pitch. */
const XiOutcomeCard = ({ title, subtitle, correct, points, outcome, footer }: XiOutcomeCardProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const misses = outcome?.picks.filter(({ started }) => !started) ?? [];
    const namesOf = (players: XiOutcomePlayer[]) => players.map(({ shortName }) => shortName).join(', ');

    return (
        <>
            <button
                type="button"
                onClick={() => setIsOpen(true)}
                disabled={!outcome}
                aria-haspopup="dialog"
                className="page-section block text-left transition-colors enabled:hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400"
            >
                <span className="flex items-center gap-3">
                    <span className="rounded-full bg-white/10 p-2 text-yellow-400">
                        <ClipboardList className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-base font-bold text-white">{title}</span>
                        <span className="block text-xs text-slate-400">{describeCorrect(correct)}</span>
                    </span>
                    <span className={`shrink-0 text-sm font-bold ${pointsTone(points)}`}>+{points} puan</span>
                    {outcome && <ChevronRight className="-mr-1 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />}
                </span>
                {outcome && (
                    <span className="mt-4 flex justify-between" aria-hidden="true">
                        {outcome.picks.map((player) => <Face key={player.id} player={player} className="aspect-square w-[8.4%] max-w-10" />)}
                    </span>
                )}
                {outcome?.hasNames && (
                    <span className="mt-3 block space-y-1 text-sm text-slate-400">
                        {misses.length > 0 && <span className="block">Başlamadı: <span className="font-semibold text-slate-300">{namesOf(misses)}</span></span>}
                        <span className="block">Sende yoktu: <span className="font-semibold text-white">{namesOf(outcome.missed)}</span></span>
                    </span>
                )}
                {/* Without details there is no sheet to name the match. */}
                {!outcome && <span className="block pt-3 text-xs text-slate-400">{subtitle}</span>}
                {footer && <span className={`block text-xs ${outcome ? 'pt-3' : 'pt-1'} text-slate-400`}>{footer}</span>}
            </button>
            {isOpen && outcome && <XiOutcomeSheet outcome={outcome} subtitle={subtitle} onClose={() => setIsOpen(false)} />}
        </>
    );
};

export default XiOutcomeCard;
