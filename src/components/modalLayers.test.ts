import { describe, expect, it } from 'vitest';
import { ADMIN_PANEL_LAYER, PLAYER_PICKER_LAYER, PLAYER_SHEET_LAYER } from './modalLayers';

const layerValue = (layer: string) => Number(/^z-\[(\d+)\]$/.exec(layer)?.[1]);

describe('modal layers', () => {
    it('keeps the player picker above the admin panel that opens it', () => {
        expect(layerValue(PLAYER_PICKER_LAYER)).toBeGreaterThan(layerValue(ADMIN_PANEL_LAYER));
    });

    it('keeps the player page above every dialog that opens it', () => {
        expect(layerValue(PLAYER_SHEET_LAYER)).toBeGreaterThan(layerValue(PLAYER_PICKER_LAYER));
    });
});
