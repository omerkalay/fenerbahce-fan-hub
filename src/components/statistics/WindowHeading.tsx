import { Maximize2 } from 'lucide-react';

interface WindowHeadingProps {
    title: string;
    note: string;
    /** Left out when the page already shows everything. */
    onOpen?: () => void;
}

/** Section title whose full list opens in a window. "Daha Fazla" is only for lists that unfold in place. */
const WindowHeading = ({ title, note, onOpen }: WindowHeadingProps) => {
    const text = (
        <>
            <span className="flex items-center justify-between gap-3">
                <span role="heading" aria-level={3} className="text-base font-bold text-white">{title}</span>
                {onOpen && <Maximize2 className="h-[18px] w-[18px] shrink-0 text-slate-400" aria-hidden="true" />}
            </span>
            <span className="mt-0.5 block text-xs text-slate-400">{note}</span>
        </>
    );
    if (!onOpen) return <div>{text}</div>;
    return (
        <button
            type="button"
            onClick={onOpen}
            aria-haspopup="dialog"
            className="block w-full rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400"
        >
            {text}
        </button>
    );
};

export default WindowHeading;
