import { useState, type ReactNode } from 'react';

export const ADMIN_BUTTON = 'min-h-11 w-full rounded-full bg-[var(--app-wash-strong)] px-4 text-sm font-bold text-[var(--app-text)] disabled:cursor-not-allowed disabled:opacity-40';
export const ADMIN_PRIMARY_BUTTON = 'min-h-11 w-full rounded-full bg-yellow-400 px-4 text-sm font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-40';

export const AdminSection = ({ title, hint, action, children }: {
    title: string;
    hint?: string;
    action?: ReactNode;
    children: ReactNode;
}) => (
    <section className="page-section first:border-t-0">
        <div className="mb-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
                <h3 className="text-base font-bold text-[var(--app-text)]">{title}</h3>
                {hint && <p className="mt-0.5 text-[13px] leading-snug text-[var(--app-muted)]">{hint}</p>}
            </div>
            {action}
        </div>
        {children}
    </section>
);

export const AdminSwitch = ({ label, hint, checked, disabled, onChange }: {
    label: string;
    hint: string;
    checked: boolean;
    disabled: boolean;
    onChange: (checked: boolean) => void;
}) => (
    <label className={`notify-option !-mx-4 !px-4 ${checked ? 'is-selected' : ''} ${disabled ? 'opacity-50' : ''}`}>
        <input
            type="checkbox"
            className="notify-input"
            aria-label={label}
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
        />
        <span className="notify-copy">
            <strong>{label}</strong>
            <small>{hint}</small>
        </span>
        <span className="notify-switch" aria-hidden="true" />
    </label>
);

/** A button that asks once more, in place, before it acts. */
export const AdminConfirmButton = ({ label, question, confirmLabel, disabled, className, onConfirm }: {
    label: string;
    question: string;
    confirmLabel: string;
    disabled: boolean;
    className: string;
    onConfirm: () => void;
}) => {
    const [asking, setAsking] = useState(false);
    if (!asking) {
        return <button type="button" disabled={disabled} onClick={() => setAsking(true)} className={className}>{label}</button>;
    }
    return (
        <div className="col-span-full space-y-2" role="group" aria-label={label}>
            <p className="text-center text-[13px] text-[var(--app-text-soft)]">{question}</p>
            <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setAsking(false)} className={ADMIN_BUTTON}>Vazgeç</button>
                <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                        setAsking(false);
                        onConfirm();
                    }}
                    className={ADMIN_PRIMARY_BUTTON}
                >{confirmLabel}</button>
            </div>
        </div>
    );
};
