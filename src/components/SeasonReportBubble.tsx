import { lazy, Suspense, useState } from 'react';
import { useAuth } from '../contexts/authContextDef';
import { SEASON_REPORT_TITLES, type SeasonReportKind } from '../utils/seasonReport';
import ErrorBoundary from './ErrorBoundary';
import SeasonReportIcon from './SeasonReportIcon';

const SeasonReportViewer = lazy(() => import('./SeasonReportViewer'));

const SEEN_STORAGE_KEY = 'fb_seen_season_report';

const readSeenReport = (): string | null => {
    try {
        return localStorage.getItem(SEEN_STORAGE_KEY);
    } catch {
        return null;
    }
};

/** The round "Karne" button beside the shares. */
const SeasonReportBubble = ({ kind, seasonStartYear }: { kind: SeasonReportKind; seasonStartYear: number }) => {
    const reportId = kind === 'half' ? String(seasonStartYear) : `${seasonStartYear}-${kind}`;
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const [seen, setSeen] = useState(() => readSeenReport() === reportId);

    const handleOpen = () => {
        setOpen(true);
        setSeen(true);
        try {
            localStorage.setItem(SEEN_STORAGE_KEY, reportId);
        } catch { /* private mode: the ring simply stays lit */ }
    };

    return (
        <>
            <button type="button" className="share-bubble" onClick={handleOpen} aria-label={SEASON_REPORT_TITLES[kind]}>
                <span className={`share-ring ${seen ? 'is-seen' : ''}`}><SeasonReportIcon className="h-full w-full" /></span>
                <span className="share-bubble-label">Karne</span>
            </button>
            {open && (
                <ErrorBoundary fallbackTitle="Karne">
                    <Suspense fallback={null}>
                        <SeasonReportViewer uid={user?.uid} kind={kind} seasonStartYear={seasonStartYear} onClose={() => setOpen(false)} />
                    </Suspense>
                </ErrorBoundary>
            )}
        </>
    );
};

export default SeasonReportBubble;
