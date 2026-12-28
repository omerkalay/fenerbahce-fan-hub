// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import BottomSheet from './BottomSheet';

it('closes with a tap outside, unless something is typed in', () => {
    const close = vi.fn();
    const { rerender } = render(<BottomSheet title="Durum" onClose={close} hasDraft><input aria-label="Sebep" /></BottomSheet>);
    const outside = () => screen.getByRole('dialog').parentElement as HTMLElement;
    fireEvent.click(outside());
    expect(close).not.toHaveBeenCalled();

    rerender(<BottomSheet title="Durum" onClose={close}><input aria-label="Sebep" /></BottomSheet>);
    fireEvent.click(screen.getByLabelText('Sebep'));
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(outside());
    expect(close).toHaveBeenCalledOnce();
});
