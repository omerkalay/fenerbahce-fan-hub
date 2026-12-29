/**
 * Stacking order for dialogs rendered through ModalViewport. Every dialog is
 * portaled to document.body, so a dialog opened from inside another one must
 * use a higher layer or it renders behind its parent.
 */
export const ADMIN_PANEL_LAYER = 'z-[120]';
export const PLAYER_PICKER_LAYER = 'z-[130]';
/** Cards of other clubs and their players open from any window but a player's page. */
export const CLUB_CARD_LAYER = 'z-[135]';
export const PLAYER_SHEET_LAYER = 'z-[140]';
