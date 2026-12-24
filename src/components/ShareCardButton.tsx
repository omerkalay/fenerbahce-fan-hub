import { Share2 } from 'lucide-react';

/** Sits beside the X of the match centre and opens the match card. */
export default function ShareCardButton({ onClick }: { onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label="Maç kartını paylaş"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--app-accent)]"
        >
            <Share2 className="h-5 w-5" aria-hidden="true" />
        </button>
    );
}
