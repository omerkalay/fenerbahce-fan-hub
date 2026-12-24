// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import SeasonSelector from './SeasonSelector';

it('lists the seasons in place and reports the picked year as a number', async () => {
    const onChange = vi.fn();
    render(
        <SeasonSelector
            value={2026}
            options={[{ startYear: 2026, label: '2026/27', badge: 'Güncel' }, { startYear: 2025, label: '2025/26' }]}
            onChange={onChange}
        />
    );

    const select = screen.getByRole('combobox', { name: 'Sezon seç' });
    expect(select).toHaveValue('2026');
    await userEvent.selectOptions(select, '2025/26');
    expect(onChange).toHaveBeenCalledWith(2025);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
