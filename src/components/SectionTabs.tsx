import { useState, type ReactNode, type RefObject } from 'react';
import SwipePager from './SwipePager';

interface SectionTabsProps<Id extends string> {
    tabs: Array<{ id: Id; label: ReactNode }>;
    value: Id;
    onChange: (id: Id) => void;
    renderTab: (id: Id) => ReactNode;
    /** The section these tabs belong to: a swipe that starts anywhere in it moves only the tabs. */
    areaRef: RefObject<HTMLElement | null>;
    /** Inside a page with tabs of its own: a swipe past the last one goes on to the next page. */
    passOn?: boolean;
    label?: string;
    /** 'pills' for two sides of the same picture, 'line' for different lists. */
    look?: 'line' | 'pills';
    className?: string;
}

const LINE_TAB = 'tap-area relative whitespace-nowrap pb-2 text-xs font-medium tracking-wide transition-all duration-200';
const PILL_TAB = 'min-h-10 flex-1 rounded-lg px-2 text-sm font-semibold transition-all';

/** Small tabs in the middle of a page, changed with a tap or a swipe inside their section. */
const SectionTabs = <Id extends string>({ tabs, value, onChange, renderTab, areaRef, passOn, label, look = 'line', className = '' }: SectionTabsProps<Id>) => {
    // While a swiped tab is still arriving, the bar already shows where it goes.
    const [arriving, setArriving] = useState<Id | null>(null);
    const shown = arriving ?? value;
    const open = (id: Id) => {
        setArriving(null);
        onChange(id);
    };
    const pills = look === 'pills';

    return (
        <>
            <div role="group" aria-label={label} className={`${pills ? 'flex rounded-xl bg-white/5 p-1' : 'flex gap-5 border-b border-white/5'} ${className}`}>
                {tabs.map(({ id, label: name }) => (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={shown === id}
                        onClick={() => open(id)}
                        className={pills
                            ? `${PILL_TAB} ${shown === id ? 'bg-[var(--app-wash-strong)] text-[var(--app-text)]' : 'text-slate-400 hover:text-white'}`
                            : `${LINE_TAB} ${shown === id ? 'text-yellow-300' : 'text-slate-500 hover:text-slate-400'}`}
                    >
                        {name}
                        {!pills && shown === id && <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-yellow-400" />}
                    </button>
                ))}
            </div>
            <SwipePager
                pages={tabs.map(({ id }) => ({ id, content: renderTab(id) }))}
                active={value}
                onChange={open}
                onSettle={setArriving}
                areaRef={areaRef}
                prepare={false}
                inPlace
                passOn={passOn}
                gap={32}
            />
        </>
    );
};

export default SectionTabs;
