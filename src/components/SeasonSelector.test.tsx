// @vitest-environment happy-dom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import SeasonSelector from './SeasonSelector';
import type { SeasonOption } from '../utils/seasons';

const options: SeasonOption[] = [
    { startYear: 2026, label: '2026/27', badge: 'Güncel' },
    { startYear: 2025, label: '2025/26' },
];

const setup = () => {
    const onChange = vi.fn();
    render(<SeasonSelector value={2026} options={options} onChange={onChange} />);
    return { onChange, user: userEvent.setup(), trigger: screen.getByRole('button', { name: 'Sezon seç: 2026/27' }) };
};

describe('SeasonSelector', () => {
    it('opens the seasons in a dialog and reports the picked one', async () => {
        const { onChange, user, trigger } = setup();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        await user.click(trigger);
        const dialog = within(screen.getByRole('dialog', { name: 'Sezon' }));
        expect(dialog.getByRole('button', { name: /2026\/27/ })).toHaveAttribute('aria-pressed', 'true');

        await user.click(dialog.getByRole('button', { name: '2025/26' }));
        expect(onChange).toHaveBeenCalledWith(2025);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('closes without a change on Escape or when the same season is picked', async () => {
        const { onChange, user, trigger } = setup();

        await user.click(trigger);
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();

        await user.click(trigger);
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /2026\/27/ }));
        expect(onChange).not.toHaveBeenCalled();
    });
});
