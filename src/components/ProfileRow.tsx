import type { ReactNode } from 'react';

/** One labelled line in a fan's or a club's profile. */
const ProfileRow = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--app-border)] py-3 text-sm last:border-0">
        <dt className="text-[var(--app-text-soft)]">{label}</dt>
        <dd className="shrink-0 font-bold tabular-nums text-[var(--app-text)]">{children}</dd>
    </div>
);

export default ProfileRow;
