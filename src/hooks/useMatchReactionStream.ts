import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { endBefore, get, limitToLast, onValue, orderByKey, query, ref } from 'firebase/database';
import { database } from '../firebase';
import { listReactionRows } from '../utils/matchReactions';
import type { MatchReactionItem } from '../types';

type ReactionMap = Record<string, MatchReactionItem>;

export const LIVE_REACTIONS = 30;
export const OLDER_REACTIONS_PAGE = 50;

/** Follows the newest reactions live and loads older ones in parts, back to kickoff. */
const useMatchReactionStream = (matchId: string, isOpen: boolean, previewItems?: MatchReactionItem[]) => {
    const isPreview = Boolean(previewItems);
    const [items, setItems] = useState<ReactionMap>(() => Object.fromEntries(Object.entries(previewItems ?? [])));
    const [hasOlder, setHasOlder] = useState(false);
    const [isLoadingOlder, setIsLoadingOlder] = useState(false);
    const [olderFailed, setOlderFailed] = useState(false);
    const itemsRef = useRef(items);
    const loadingRef = useRef(false);

    const store = useCallback((next: ReactionMap) => {
        itemsRef.current = next;
        setItems(next);
    }, []);

    useEffect(() => {
        if (isPreview || !isOpen) return;
        const stream = query(ref(database, `matchReactions/${matchId}/items`), orderByKey(), limitToLast(LIVE_REACTIONS));
        return onValue(stream, (snapshot) => {
            const latest = (snapshot.val() || {}) as ReactionMap;
            const keys = Object.keys(latest);
            if (keys.some((key) => itemsRef.current[key])) {
                store({ ...itemsRef.current, ...latest });
                return;
            }
            // First load, or a long pause that left a gap: start again from the newest ones.
            store(latest);
            setHasOlder(keys.length >= LIVE_REACTIONS);
        }, (loadError) => {
            console.error('Match reactions could not be loaded:', loadError);
        });
    }, [isOpen, isPreview, matchId, store]);

    const loadOlder = useCallback(async () => {
        const oldestKey = Object.keys(itemsRef.current).sort()[0];
        if (isPreview || loadingRef.current || !oldestKey) return;
        loadingRef.current = true;
        setIsLoadingOlder(true);
        setOlderFailed(false);
        try {
            const snapshot = await get(query(
                ref(database, `matchReactions/${matchId}/items`),
                orderByKey(),
                endBefore(oldestKey),
                limitToLast(OLDER_REACTIONS_PAGE)
            ));
            // The stream may have started again meanwhile; this page would then leave a gap.
            if (itemsRef.current[oldestKey]) {
                const older = (snapshot.val() || {}) as ReactionMap;
                store({ ...older, ...itemsRef.current });
                setHasOlder(Object.keys(older).length >= OLDER_REACTIONS_PAGE);
            }
        } catch (loadError) {
            console.error('Older match reactions could not be loaded:', loadError);
            setOlderFailed(true);
        } finally {
            loadingRef.current = false;
            setIsLoadingOlder(false);
        }
    }, [isPreview, matchId, store]);

    const addPreviewItem = useCallback((item: MatchReactionItem) => {
        store({ ...itemsRef.current, [`own-${item.at}`]: item });
    }, [store]);

    const rows = useMemo(() => listReactionRows(items), [items]);
    return { rows, hasOlder, isLoadingOlder, olderFailed, loadOlder, addPreviewItem };
};

export default useMatchReactionStream;
