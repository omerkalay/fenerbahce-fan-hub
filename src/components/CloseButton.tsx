import type { Ref } from 'react';
import { X } from 'lucide-react';

interface CloseButtonProps {
    onClick: () => void;
    label?: string;
    className?: string;
    ref?: Ref<HTMLButtonElement>;
}

/** The one X every window closes with. */
export default function CloseButton({ onClick, label = 'Kapat', className = '', ref }: CloseButtonProps) {
    return (
        <button
            ref={ref}
            type="button"
            onClick={onClick}
            aria-label={label}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--app-accent)] ${className}`}
        >
            <X className="h-5 w-5" aria-hidden="true" />
        </button>
    );
}
