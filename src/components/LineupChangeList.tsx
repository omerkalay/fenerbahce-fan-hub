import SubArrow from './match-lineups/SubArrow';
import { localizeTeamName } from '../utils/localize';
import { localizePlayerName } from '../utils/playerDisplay';
import type { LineupChanges } from '../utils/lineupChanges';

const Names = ({ names, direction }: { names: string[]; direction: 'in' | 'out' }) => (
    <span className="block min-w-0 space-y-2">
        <span className="sr-only">{direction === 'in' ? 'Girenler' : 'Çıkanlar'}</span>
        {names.map((name) => (
            <span key={name} className="flex min-w-0 items-center gap-2">
                <SubArrow direction={direction} />
                <span className={`truncate text-[13px] ${direction === 'in' ? 'font-semibold text-white' : 'font-medium text-slate-400'}`}>
                    {localizePlayerName(name)}
                </span>
            </span>
        ))}
    </span>
);

/** Only spans, because on the home screen it sits inside a button. */
export default function LineupChangeList({ changes, className = '' }: { changes: LineupChanges; className?: string }) {
    const opponent = localizeTeamName(changes.opponentName);
    const count = changes.cameIn.length;

    return (
        <span className={`block ${className}`}>
            <span className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-bold text-white">
                    {count === 0 ? `${opponent} maçıyla aynı ilk 11` : `${opponent} maçına göre ${count} değişiklik`}
                </span>
                <span className="shrink-0 text-xs font-medium text-slate-500">
                    {new Date(changes.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}
                </span>
            </span>
            {count > 0 && (
                <span className="mt-2.5 grid grid-cols-2 gap-3">
                    <Names names={changes.cameIn} direction="in" />
                    <Names names={changes.wentOut} direction="out" />
                </span>
            )}
        </span>
    );
}
