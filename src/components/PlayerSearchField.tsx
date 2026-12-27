import { Search } from 'lucide-react';

/** The search field that stays at the top of a player list window. */
const PlayerSearchField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <div className="sticky top-0 z-30 bg-[var(--app-surface)] px-5 pb-3">
        <div className="flex h-11 items-center gap-3 rounded-full bg-[var(--app-wash-strong)] px-4">
            <Search className="h-[18px] w-[18px] shrink-0 text-[var(--app-muted)]" aria-hidden="true" />
            <input
                type="text"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder="İsim ya da forma no"
                aria-label="Oyuncu ara"
                className="min-w-0 flex-1 bg-transparent text-base text-[var(--app-text)] outline-none placeholder:text-[var(--app-muted)]"
            />
            {value && (
                <button type="button" onClick={() => onChange('')} className="shrink-0 text-[13px] font-semibold text-[var(--app-text-soft)]">
                    Temizle
                </button>
            )}
        </div>
    </div>
);

export default PlayerSearchField;
