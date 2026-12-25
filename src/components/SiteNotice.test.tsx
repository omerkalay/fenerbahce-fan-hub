// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SiteNotice from './SiteNotice';
import { showSiteNotice } from '../utils/siteNotice';

describe('SiteNotice', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('shows the latest message and clears it by itself or with the X', () => {
        render(<SiteNotice />);
        act(() => showSiteNotice('Oy verilemedi.'));
        act(() => { vi.advanceTimersByTime(4_000); });
        act(() => showSiteNotice('Kaydedildi.'));
        act(() => { vi.advanceTimersByTime(4_000); });
        expect(screen.getByRole('status')).toHaveTextContent('Kaydedildi.');
        expect(screen.queryByText('Oy verilemedi.')).not.toBeInTheDocument();
        act(() => { vi.advanceTimersByTime(1_000); });
        expect(screen.getByRole('status')).toBeEmptyDOMElement();

        act(() => showSiteNotice('Tekrar dene.'));
        fireEvent.click(screen.getByRole('button', { name: 'Mesajı kapat' }));
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });
});
