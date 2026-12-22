/**
 * What sits behind the cards in the classic theme.
 *
 * A per-device preference like the theme. `motion` plays the clip, `still`
 * holds its first frame, and `plain` drops the artwork for one flat colour.
 * The key and its `on` / `off` values predate `plain`, so a choice saved by an
 * older version keeps working.
 */

export type BackdropId = 'motion' | 'still' | 'plain';

export const BACKDROP_STORAGE_KEY = 'fenerbahce-fan-hub.motion-backdrop.v1';

/** Fired on `window` so every reader updates when the preference changes. */
export const BACKDROP_EVENT = 'fb-hub:backdrop';

export const DEFAULT_BACKDROP: BackdropId = 'motion';

const SAVED_VALUES: Record<BackdropId, string> = {
  motion: 'on',
  still: 'off',
  plain: 'plain',
};

export const loadBackdrop = (storage?: Pick<Storage, 'getItem'>): BackdropId => {
  if (!storage) return DEFAULT_BACKDROP;

  try {
    const saved = storage.getItem(BACKDROP_STORAGE_KEY);
    if (saved === SAVED_VALUES.still) return 'still';
    if (saved === SAVED_VALUES.plain) return 'plain';
    return DEFAULT_BACKDROP;
  } catch {
    return DEFAULT_BACKDROP;
  }
};

export const persistBackdrop = (
  backdrop: BackdropId,
  storage?: Pick<Storage, 'setItem'>,
): boolean => {
  if (!storage) return false;

  try {
    storage.setItem(BACKDROP_STORAGE_KEY, SAVED_VALUES[backdrop]);
    return true;
  } catch {
    return false;
  }
};
