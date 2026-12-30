import type { ClubPointsRow, CountryPoints } from '../../types';
import { shortTeamName } from '../../utils/localize';
import { FENERBAHCE_ESPN_ID } from '../../utils/uefaTies';
import TeamButton from '../clubs/TeamButton';
import UefaTeamCrest from '../UefaTeamCrest';

const formatPoints = (value: number) => value.toLocaleString('tr-TR', { maximumFractionDigits: 3 });

const describeGaps = (own: ClubPointsRow, above?: ClubPointsRow, below?: ClubPointsRow) => [
    above && `${shortTeamName(above.name)} ${formatPoints(above.total - own.total)} puan önde`,
    below && `${shortTeamName(below.name)} ${formatPoints(own.total - below.total)} puan geride`
].filter(Boolean).join(', ');

const ClubRow = ({ club }: { club: ClubPointsRow }) => {
    const isOwn = club.id === FENERBAHCE_ESPN_ID;
    const name = shortTeamName(club.name);
    return (
        <li className={`border-t border-[var(--app-border)] text-sm ${isOwn ? 'font-bold text-yellow-400' : 'text-white'}`}>
            <TeamButton teamId={club.id} className="flex min-h-11 w-full items-center gap-2 text-left">
                <span className={`w-7 shrink-0 text-right text-xs tabular-nums ${isOwn ? '' : 'text-slate-400'}`}>{club.rank}</span>
                <UefaTeamCrest team={{ id: club.id, name, shortName: name, logo: null }} className="h-6 w-6" />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className="w-11 shrink-0 text-right text-xs font-normal tabular-nums text-slate-400">+{formatPoints(club.season)}</span>
                <span className={`w-12 shrink-0 text-right tabular-nums ${isOwn ? '' : 'font-semibold text-white'}`}>{formatPoints(club.total)}</span>
            </TeamButton>
        </li>
    );
};

/** Where Fenerbahçe stands among Europe's clubs over five seasons. */
const ClubPointsView = ({ ranking }: { ranking: NonNullable<CountryPoints['clubRanking']> }) => {
    const { around, turkish = [] } = ranking;
    const index = around.findIndex(({ id }) => id === FENERBAHCE_ESPN_ID);
    const own = around[index];
    if (!own) return null;

    return (
        <div className="pb-4">
            <section className="px-4 pt-5" aria-label="Kulüp sıralaması">
                <h3 className="text-base font-bold text-white">Fenerbahçe {own.rank}. sırada</h3>
                <p className="mt-1 text-xs leading-5 text-slate-400">
                    {describeGaps(own, around[index - 1], around[index + 1])}.
                    <span className="block">Bir galibiyet 2, bir beraberlik 1 puan.</span>
                </p>
                <p className="mt-4 flex justify-end gap-2 pb-1.5 text-xs text-slate-400" aria-hidden="true">
                    <span>Bu sezon</span>
                    <span className="w-12 text-right">5 sezon</span>
                </p>
                <ol>{around.map((club) => <ClubRow key={club.id} club={club} />)}</ol>
            </section>
            {turkish.length > 0 && (
                <section className="mt-4 border-t border-[var(--app-border)] px-4 pt-5" aria-label="Diğer Türk takımları">
                    <h3 className="mb-3 text-base font-bold text-white">Diğer Türk takımları</h3>
                    <ol>{turkish.map((club) => <ClubRow key={club.id} club={club} />)}</ol>
                </section>
            )}
        </div>
    );
};

export default ClubPointsView;
