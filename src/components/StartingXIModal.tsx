import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import MatchLineups from './MatchLineups';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import type { PublishedMatchLineups } from '../types';
import type { LineupChanges } from '../utils/lineupChanges';

interface StartingXIModalProps {
    visible: boolean;
    data: PublishedMatchLineups;
    onClose: () => void;
    isSimulation?: boolean;
    useSquadPhotos?: boolean;
    /** Fenerbahçe's changes since the last match. */
    changes?: LineupChanges | null;
    /** False once the match has started. */
    isNew?: boolean;
}

const StartingXIModal = ({
    visible,
    data,
    onClose,
    isSimulation = false,
    useSquadPhotos = true,
    changes = null,
    isNew = true,
}: StartingXIModalProps) => {
    useBodyScrollLock(visible);
    if (!visible) return null;
    const availableSides = (['home', 'away'] as const).filter((side) => Boolean(data.lineups[side]));
    const singleManualLineup = availableSides.length === 1 && data.sources?.[availableSides[0]] === 'manual';

    return (
        <ModalViewport
            onClose={onClose}
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 backdrop-blur-sm animate-fadeIn sm:items-center"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label="İlk 11"
                className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/10 bg-[var(--app-surface)] animate-slideUp"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-white/10 p-4">
                    <div>
                        <p className="text-lg font-bold text-white">
                            {isSimulation ? 'Simülasyon İlk 11’i' : singleManualLineup ? 'Fenerbahçe İlk 11’i' : isNew ? 'İlk 11’ler Açıklandı' : 'İlk 11’ler'}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                            {isSimulation
                                ? 'Kaynak: Yerel geliştirme verisi'
                                : `Kaynak: ${singleManualLineup ? 'Yönetim paneli' : data.sources?.home === 'manual' || data.sources?.away === 'manual' ? 'Yönetim paneli / ESPN' : 'ESPN'}`}
                        </p>
                    </div>
                    <CloseButton onClick={onClose} className="-mr-2" />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-3">
                    <MatchLineups
                        lineups={data.lineups}
                        homeTeamName={data.homeTeam.name}
                        awayTeamName={data.awayTeam.name}
                        matchId={data.matchId}
                        useSquadPhotos={useSquadPhotos}
                        embedded
                        changes={changes}
                    />
                </div>
            </div>
        </ModalViewport>
    );
};

export default StartingXIModal;
