import { useCallback, useState, type ReactNode } from 'react';
import PlayerSheet from '../components/player/PlayerSheet';
import { PlayerSheetContext, type PlayerSheetTarget } from './playerSheetContextDef';

export const PlayerSheetProvider = ({ enabled = true, children }: { enabled?: boolean; children: ReactNode }) => {
    const [target, setTarget] = useState<PlayerSheetTarget | null>(null);
    const close = useCallback(() => setTarget(null), []);

    return (
        <PlayerSheetContext.Provider value={enabled ? setTarget : null}>
            {children}
            {target && <PlayerSheet target={target} onClose={close} />}
        </PlayerSheetContext.Provider>
    );
};
