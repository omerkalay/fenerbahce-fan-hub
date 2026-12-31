import { useSquadValues } from '../hooks/useSquadValues';
import { formatMarketValue } from '../utils/marketValue';

interface HeadValueProps {
    label: string;
    value: number | null | undefined;
}

/** The euro value under the name at the top of a player's or club's card; nothing without one. */
const HeadValue = ({ label, value }: HeadValueProps) => {
    if (!value || value <= 0) return null;
    return (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-sm font-bold tabular-nums text-[var(--app-text)]">{formatMarketValue(value)}</span>
            <span className="text-xs text-[var(--app-muted)]">{label}</span>
        </p>
    );
};

export const SquadHeadValue = ({ teamId }: { teamId: string }) => (
    <HeadValue label="kadro değeri" value={useSquadValues()?.clubs?.[teamId]?.total} />
);

export default HeadValue;
