// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LineupCardSheet from './LineupCardSheet';
import type { PitchPlayers } from '../types';

const draw = vi.hoisted(() => vi.fn());
vi.mock('../utils/lineupCardImage', () => ({ drawLineupCard: draw }));

const players: PitchPlayers = { ST: { id: 1, name: 'Vedat Muriqi', position: 'F', number: 19 } };
const card = () => <LineupCardSheet formation="4-2-3-1" players={{ ...players }} onClose={vi.fn()} />;

describe('LineupCardSheet', () => {
    const share = vi.fn();

    beforeEach(() => {
        draw.mockReset().mockResolvedValue(new Blob(['x'], { type: 'image/png' }));
        share.mockReset().mockResolvedValue(undefined);
        Object.assign(navigator, { share, canShare: () => true });
        URL.createObjectURL = vi.fn(() => 'blob:card');
        URL.revokeObjectURL = vi.fn();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        Reflect.deleteProperty(navigator, 'share');
        Reflect.deleteProperty(navigator, 'canShare');
    });

    it('draws the lineup once and shares it with a line of text', async () => {
        vi.stubGlobal('CSS', { supports: () => false });
        const { rerender } = render(card());
        fireEvent.click(await screen.findByRole('button', { name: 'Paylaş' }));
        rerender(card());

        expect(draw).toHaveBeenCalledExactlyOnceWith('4-2-3-1', players);
        expect(share.mock.calls[0][0].files[0].type).toBe('image/png');
        expect(share.mock.calls[0][0].text).toContain('Benim 4-2-3-1 kadrom!');
    });

    it('shares only the picture on an iPhone', async () => {
        vi.stubGlobal('CSS', { supports: () => true });
        render(card());
        fireEvent.click(await screen.findByRole('button', { name: 'Paylaş' }));
        expect(Object.keys(share.mock.calls[0][0])).toEqual(['files']);
    });
});
