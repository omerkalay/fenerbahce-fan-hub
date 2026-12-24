// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
vi.mock('../firebase', () => ({ database: {}, auth: {}, getFirebaseMessaging: vi.fn() }));

import LiveMatchModal from './LiveMatchModal';

afterEach(cleanup);

describe('LiveMatchModal', () => {
    it('leaves the focus alone when a live update re-renders the page', () => {
        const { rerender } = render(<LiveMatchModal visible liveMatchData={null} onClose={() => undefined} />);
        const closeButton = screen.getByRole('button', { name: 'Canlı maç merkezini kapat' });
        expect(document.activeElement).toBe(closeButton);

        closeButton.blur();
        const latestClose = vi.fn();
        rerender(<LiveMatchModal visible liveMatchData={null} onClose={latestClose} />);
        expect(document.activeElement).not.toBe(closeButton);

        fireEvent.keyDown(document, { key: 'Escape' });
        expect(latestClose).toHaveBeenCalledTimes(1);
    });
});
