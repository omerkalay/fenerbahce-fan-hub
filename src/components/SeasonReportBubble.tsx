import { lazy, Suspense, useState } from 'react';
import { useAuth } from '../contexts/authContextDef';
import { getReportTitle, type SeasonReportKind } from '../utils/seasonReport';
import ErrorBoundary from './ErrorBoundary';
import SeasonReportIcon from './SeasonReportIcon';

const SeasonReportViewer = lazy(() => import('./SeasonReportViewer'));

const SEEN_STORAGE_KEY = 'fb_seen_season_report';

/** The year's report can be out together with Devre Arası Karnesi, so it is remembered on its own. */
const storageKeyOf = (kind: SeasonReportKind) => (kind === 'year' ? `${SEEN_STORAGE_KEY}_year` : SEEN_STORAGE_KEY);

const readSeenReport = (kind: SeasonReportKind): string | null => {
    try {
        return localStorage.getItem(storageKeyOf(kind));
    } catch {
        return null;
    }
};

/** The round "Karne" button beside the shares. */
const SeasonReportBubble = ({ kind, seasonStartYear }: { kind: SeasonReportKind; seasonStartYear: number }) => {
    const reportId = kind === 'full' ? `${seasonStartYear}-full` : String(seasonStartYear);
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const [seen, setSeen] = useState(() => readSeenReport(kind) === reportId);

    const handleOpen = () => {
        setOpen(true);
        setSeen(true);
        try {
            localStorage.setItem(storageKeyOf(kind), reportId);
        } catch { /* private mode: the ring simply stays lit */ }
    };

    return (
        <>
            <button type="button" className="share-bubble" onClick={handleOpen} aria-label={getReportTitle(kind, seasonStartYear)}>
                <span className={`share-ring ${seen ? 'is-seen' : ''}`}><SeasonReportIcon year={kind === 'year' ? seasonStartYear : undefined} className="h-full w-full" /></span>
                <span className="share-bubble-label">{kind === 'year' ? 'Özet' : 'Karne'}</span>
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
