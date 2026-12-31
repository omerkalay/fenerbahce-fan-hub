// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { applyBackdropToDocument, applyMatchSkinToDocument } from './documentLook';

describe('browser color', () => {
  const color = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

  beforeEach(() => {
    document.documentElement.removeAttribute('data-match-skin');
    document.documentElement.removeAttribute('data-backdrop');
    document.head.innerHTML = '<meta name="theme-color" content="#0f172a">';
  });

  it('follows the match skin and returns to the ground afterwards', () => {
    applyBackdropToDocument('motion', document);
    expect(color()).toBe('#01051b');
    applyMatchSkinToDocument('ucl-night', document);
    expect(document.documentElement.dataset.matchSkin).toBe('ucl-night');
    expect(color()).toBe('#0d2280');
    applyMatchSkinToDocument('cup-europa', document);
    expect(color()).toBe('#070f33');
    applyMatchSkinToDocument('default', document);
    expect(document.documentElement.dataset.matchSkin).toBeUndefined();
    expect(color()).toBe('#01051b');
  });

  it('matches the plain backdrop outside match skins', () => {
    applyBackdropToDocument('plain', document);
    expect(color()).toBe('#040919');
    applyMatchSkinToDocument('ucl-night', document);
    expect(color()).toBe('#0d2280');
    applyMatchSkinToDocument('default', document);
    applyBackdropToDocument('motion', document);
    expect(color()).toBe('#01051b');
  });
});
