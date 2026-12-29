// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MatchCardSheet from './MatchCardSheet';
import { buildDevLiveSimulation } from '../dev/liveMatchSimulation';

const mocks = vi.hoisted(() => ({
    data: {} as Record<string, unknown>,
    user: null as { uid: string } | null,
    draw: vi.fn()
}));

vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: (_: unknown, path: string) => path,
    get: async (path: string) => ({ val: () => mocks.data[path] ?? null })
}));
vi.mock('../contexts/authContextDef', () => ({ useAuth: () => ({ user: mocks.user, loading: false }) }));
vi.mock('../services/api', () => ({ fetchSquad: async () => [] }));
vi.mock('../utils/matchCardImage', () => ({ drawMatchCard: mocks.draw }));

const match = { ...buildDevLiveSimulation('finished').liveMatchData, matchId: 'e1' };
const kickoffAt = Date.UTC(2026, 11, 16, 20);
const show = () => render(
    <MatchCardSheet match={match} competition="Şampiyonlar Ligi" kickoffAt={kickoffAt} predictionMatchId="55" onClose={vi.fn()} />
);
const HINT = /Skor tahmini yaptığın maçlarda/;

describe('MatchCardSheet', () => {
    beforeEach(() => {
        mocks.data = {};
        mocks.user = null;
        mocks.draw.mockReset().mockResolvedValue(new Blob(['x'], { type: 'image/png' }));
        vi.stubGlobal('CSS', { supports: () => false });
        URL.createObjectURL = vi.fn(() => 'blob:card');
        URL.revokeObjectURL = vi.fn();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        Reflect.deleteProperty(navigator, 'share');
        Reflect.deleteProperty(navigator, 'canShare');
    });

    it('shares one picture with the signed-in fan\'s prediction', async () => {
        const share = vi.fn().mockResolvedValue(undefined);
        Object.assign(navigator, { share, canShare: () => true });
        mocks.user = { uid: 'u1' };
        mocks.data['predictions/matches/55/entries/u1'] = { fenerbahce: 3, opponent: 2 };
        show();

        fireEvent.click(await screen.findByRole('button', { name: 'Paylaş' }));
        expect(share.mock.calls[0][0].files[0].type).toBe('image/png');
        expect(share.mock.calls[0][0].text).toContain('Fenerbahçe 3-2 Olympique Lyonnais');
        expect(mocks.draw.mock.calls[0][0].prediction).toEqual({ score: '3-2', result: 'Tam skor' });
        expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    });

    it('shares only the picture on an iPhone, which can drop it when text comes along', async () => {
        const share = vi.fn().mockResolvedValue(undefined);
        Object.assign(navigator, { share, canShare: () => true });
        vi.stubGlobal('CSS', { supports: () => true });
        show();

        fireEvent.click(await screen.findByRole('button', { name: 'Paylaş' }));
        expect(Object.keys(share.mock.calls[0][0])).toEqual(['files']);
    });

    it('works without signing in and offers a download where sharing is missing', async () => {
        show();
        expect(await screen.findByText(HINT)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Kartı indir' })).toBeEnabled();
        expect(screen.queryByRole('button', { name: 'Paylaş' })).not.toBeInTheDocument();
        expect(mocks.draw.mock.calls[0][0].prediction).toBeNull();
    });

    it('says so when the card cannot be drawn', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        mocks.draw.mockRejectedValue(new Error('no canvas'));
        show();
        expect(await screen.findByText(/Kart hazırlanamadı/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Kartı indir' })).toBeDisabled();
    });
});
