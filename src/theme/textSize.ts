/** How large the texts are on this device. Everything is sized in rem, so the root size carries it. */
export type TextSize = 'normal' | 'large';

const TEXT_SIZE_KEY = 'fenerbahce-fan-hub.text-size.v1';

export const loadTextSize = (): TextSize => {
  try {
    return window.localStorage.getItem(TEXT_SIZE_KEY) === 'large' ? 'large' : 'normal';
  } catch {
    return 'normal';
  }
};

export const applyTextSize = (size: TextSize): void => {
  document.documentElement.dataset.textSize = size;
};

export const saveTextSize = (size: TextSize): void => {
  applyTextSize(size);
  try {
    window.localStorage.setItem(TEXT_SIZE_KEY, size);
  } catch {
    // Without storage the choice lasts until the site is closed.
  }
};
