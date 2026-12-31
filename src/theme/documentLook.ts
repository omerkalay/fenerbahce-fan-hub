import type { BackdropId } from './backdrop';
import type { MatchSkin } from './matchSkin';

/** Ground of the moving and still backdrops; index.css and index.html carry the same value. */
const GROUND_COLOR = '#01051b';

/** Ground of the plain backdrop; index.css and index.html carry the same value. */
const PLAIN_BACKDROP_COLOR = '#040919';

/** Ground of the cup nights; index.css carries the same values. */
const MATCH_SKIN_COLORS: Record<string, string> = {
  'ucl-night': '#0d2280',
  'cup-europa': '#070f33',
  'cup-conference': '#070f33',
};

const syncBrowserColor = (targetDocument: Document): void => {
  const { matchSkin, backdrop } = targetDocument.documentElement.dataset;
  const ground = backdrop === 'plain' ? PLAIN_BACKDROP_COLOR : GROUND_COLOR;
  targetDocument.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute('content', MATCH_SKIN_COLORS[matchSkin ?? ''] ?? ground);
};

export const applyBackdropToDocument = (backdrop: BackdropId, targetDocument: Document): void => {
  targetDocument.documentElement.dataset.backdrop = backdrop;
  syncBrowserColor(targetDocument);
};

export const applyMatchSkinToDocument = (skin: MatchSkin, targetDocument: Document): void => {
  if (skin !== 'default') targetDocument.documentElement.dataset.matchSkin = skin;
  else delete targetDocument.documentElement.dataset.matchSkin;
  syncBrowserColor(targetDocument);
};
