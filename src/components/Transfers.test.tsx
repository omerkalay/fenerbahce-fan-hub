// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Transfer } from '../types';
import Transfers from './Transfers';

const stored = vi.hoisted(() => ({ value: null as unknown, countries: null as unknown }));
vi.mock('../services/api', () => ({ fetchPlayerDirectory: vi.fn().mockResolvedValue([]) }));
vi.mock('../firebase', () => ({ database: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((_database: unknown, path: string) => path),
    onValue: vi.fn((path: string, next) => { if (stored.value !== undefined) next({ val: () => (path === 'cache/transfers' ? stored.value : path === 'cache/transferWindows/countries' ? stored.countries : null) }); return vi.fn(); })
}));

const move = (extra: Partial<Transfer>): Transfer => ({ kind: 'in', name: 'Mason Greenwood', clubId: '176', clubName: 'Marseille', seasonStartYear: 2026, window: 'summer', ...extra });
const moves = {
    a: move({}),
    b: move({ kind: 'out', name: 'Giden Kaptan', clubId: undefined, clubName: undefined, window: 'winter', at: 5 }),
    c: move({ name: 'Kiralık Dönen', clubName: 'Kasimpasa', isLoanReturn: true })
};
const setDate = (date: string) => vi.setSystemTime(new Date(`${date}T12:00:00+03:00`));

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); stored.value = { updatedAt: 1, moves }; stored.countries = null; });
afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); });

it('shows the open window on the home screen and the season behind it', async () => {
    setDate('2027-01-10');
    render(<Transfers seasonState="active" place="home" />);
    expect(screen.getByText('Dönem 5 Şubat’ta kapanıyor')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Gitti')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Bütün transferleri aç' }));
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByText('2026/27, 2 gelen, 1 giden')).toBeInTheDocument();
    expect(sheet.getByText(/Kiralıktan döndü/)).toBeInTheDocument();
});

it('says so while nobody came or went, and stays away until the data is there', () => {
    setDate('2027-01-10');
    stored.value = { updatedAt: 1 };
    const { unmount } = render(<Transfers seasonState="active" place="home" />);
    expect(screen.getByText('Henüz gelen ya da giden yok.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    unmount();
    stored.value = null;
    expect(render(<Transfers seasonState="active" place="home" />).container).toBeEmptyDOMElement();
});

it('is in one place at a time', () => {
    setDate('2027-01-10');
    expect(render(<Transfers seasonState="active" place="season" />).container).toBeEmptyDOMElement();
    setDate('2027-02-20');
    expect(render(<Transfers seasonState="active" place="home" />).container).toBeEmptyDOMElement();
    render(<Transfers seasonState="active" place="season" />);
    expect(screen.getByText('2026/27, 2 gelen, 1 giden')).toBeInTheDocument();
});

it('draws the last answer with the page', () => {
    setDate('2027-01-10');
    render(<Transfers seasonState="active" place="home" />).unmount();
    stored.value = undefined;
    render(<Transfers seasonState="active" place="home" />);
    expect(screen.getByText('Gitti')).toBeInTheDocument();
});

const windows = {
    TUR: [{ opens: '2027-01-01', closes: '2027-02-05' }],
    ENG: [{ opens: '2027-01-01', closes: '2027-02-01' }],
    USA: [{ opens: '2027-01-29', closes: '2027-03-25' }]
};
const openClosingDays = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Bütün transferleri aç' }));
    await userEvent.click(screen.getByRole('button', { name: 'Kapanış günleri' }));
};
/** The page was in the background when the day changed. */
const comeBackOn = (date: string) => {
    setDate(date);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
};

it('lists when the other leagues close, also before the first transfer', async () => {
    setDate('2027-02-03');
    stored.value = { updatedAt: 1 };
    stored.countries = windows;
    render(<Transfers seasonState="active" place="home" />);
    await openClosingDays();
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByText('2 gün kaldı')).toBeInTheDocument();
    expect(sheet.getByText('25 Mart')).toBeInTheDocument();
    expect(sheet.getByText('Kapandı').closest('li')).toHaveTextContent('İngiltere');
});

it('keeps the list in İstatistikler while another league is open, and moves on with the day', async () => {
    setDate('2027-02-06');
    stored.value = { updatedAt: 1 };
    stored.countries = windows;
    render(<Transfers seasonState="active" place="season" />);
    await openClosingDays();
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByText('47 gün kaldı')).toBeInTheDocument();
    comeBackOn('2027-03-25');
    expect(sheet.getByText('Bugün kapanıyor')).toBeInTheDocument();
});

it('goes back to the first list when there is nothing left to close', async () => {
    setDate('2027-03-25');
    stored.countries = windows;
    render(<Transfers seasonState="active" place="season" />);
    await openClosingDays();
    comeBackOn('2027-03-26');
    expect(screen.queryByRole('button', { name: 'Kapanış günleri' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gelenler' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByRole('dialog')).getByText('Mason Greenwood')).toBeInTheDocument();
});
