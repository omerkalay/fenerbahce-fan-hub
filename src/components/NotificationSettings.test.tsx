// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockOpenDraft = vi.fn();
const mockCloseDraft = vi.fn();
const mockSaveNotifications = vi.fn();
const mockSignInWithGoogle = vi.fn();
let mockUser: User | null = null;
let mockHasActive = false;
let mockHasDraftChanges = false;
let mockIsDeviceOff = false;

vi.mock('../contexts/authContextDef', () => ({
  useAuth: () => ({
    user: mockUser,
    signInWithGoogle: mockSignInWithGoogle,
  }),
}));

vi.mock('../hooks/useBodyScrollLock', () => ({
  default: vi.fn(),
}));

vi.mock('../hooks/useNotificationPreferences', () => ({
  default: () => ({
    selectedOptions: { liveGoals: mockHasActive, shares: mockHasActive },
    currentDraftOptions: {
      generalNotifications: false,
      threeHours: false,
      oneHour: false,
      thirtyMinutes: false,
      fifteenMinutes: false,
      dailyCheck: false,
    },
    hasDraftChanges: mockHasDraftChanges,
    draftMatchCount: 0,
    draftGeneralCount: 0,
    hasActiveNotifications: mockHasActive,
    isDeviceOff: mockIsDeviceOff,
    isSaving: false,
    toggleOption: vi.fn(),
    openDraft: mockOpenDraft,
    closeDraft: mockCloseDraft,
    saveNotifications: mockSaveNotifications,
  }),
}));

vi.mock('./GoogleSignInModal', () => {
  const Modal = ({
    open,
    children,
  }: {
    open: boolean;
    children: ReactNode;
  }) => open ? <div data-testid="sign-in-modal">{children}</div> : null;
  const Button = ({ onClick }: { onClick: () => void }) => (
    <button type="button" onClick={onClick}>Google ile giriş yap</button>
  );
  Modal.displayName = 'GoogleSignInModal';
  return { default: Modal, GoogleSignInButton: Button };
});

import NotificationSettings from './NotificationSettings';
import { BACKDROP_STORAGE_KEY } from '../theme/backdrop';
import { loadTextSize } from '../theme/textSize';

describe('NotificationSettings general settings flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = null;
    mockHasActive = false;
    mockHasDraftChanges = false;
    mockIsDeviceOff = false;
    window.localStorage.clear();
  });

  it('opens the notification page for the link in the list behind the bell', () => {
    mockUser = { uid: 'fan' } as User;
    window.history.replaceState(null, '', '/?ayar=bildirim');
    render(<NotificationSettings />);
    expect(mockOpenDraft).toHaveBeenCalledOnce();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('shows only the appearance page in appearance-only mode', () => {
    render(<NotificationSettings appearanceOnly />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));

    expect(screen.getByRole('radio', { name: 'Düz renk' })).toBeDefined();
    expect(screen.queryByText('Bildirimler')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ayarlara dön' })).toBeNull();
  });

  it('lets a signed-out user choose the backdrop', () => {
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));

    fireEvent.click(screen.getByRole('button', { name: /^Görünüm/ }));

    expect(screen.getByRole('radio', { name: 'Düz renk' }).getAttribute('aria-checked')).toBe('true');
    expect(window.localStorage.getItem(BACKDROP_STORAGE_KEY)).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Hareketli' }));
    expect(screen.getByRole('radio', { name: 'Hareketli' }).getAttribute('aria-checked')).toBe('true');
    expect(window.localStorage.getItem(BACKDROP_STORAGE_KEY)).toBe('on');
  });

  it('makes the texts larger at once and remembers it on this device', () => {
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    fireEvent.click(screen.getByRole('button', { name: /^Görünüm/ }));
    expect(screen.getByRole('radio', { name: 'Normal' }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('radio', { name: 'Büyük' }));
    expect(screen.getByRole('radio', { name: 'Büyük' }).getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.dataset.textSize).toBe('large');
    expect(loadTextSize()).toBe('large');

    fireEvent.click(screen.getByRole('radio', { name: 'Normal' }));
    expect(document.documentElement.dataset.textSize).toBe('normal');
    expect(loadTextSize()).toBe('normal');
  });

  it('asks for sign-in only when a signed-out user opens notifications', () => {
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    expect(screen.queryByTestId('sign-in-modal')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Bildirimler Giriş yap ve ayarla' }));
    expect(screen.getByTestId('sign-in-modal')).toBeDefined();
  });

  it('shows how many notifications are on and opens their page', () => {
    mockUser = { uid: 'user-1' } as User;
    mockHasActive = true;
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bildirimler 2 bildirim açık' }));

    expect(mockOpenDraft).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Bildirimler' })).toBeDefined();
    expect(screen.queryByTestId('sign-in-modal')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull();
  });

  it('offers to switch on a device that is not allowed to show notifications yet', async () => {
    mockUser = { uid: 'fan' } as User;
    mockHasActive = true;
    mockIsDeviceOff = true;
    mockSaveNotifications.mockResolvedValue(true);
    render(<NotificationSettings />);
    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    fireEvent.click(screen.getByRole('button', { name: /Bu cihazda kapalı/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Bu cihazda aç' })); });
    expect(mockSaveNotifications).toHaveBeenCalledTimes(1);
  });

  it('goes back to the menu and drops unsaved changes', () => {
    mockUser = { uid: 'user-1' } as User;
    mockHasDraftChanges = true;
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    fireEvent.click(screen.getByRole('button', { name: /^Bildirimler/ }));
    expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlara dön' }));
    expect(mockCloseDraft).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Ayarlar' })).toBeDefined();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('returns to the menu after a save and stays on the page when it fails', async () => {
    mockUser = { uid: 'user-1' } as User;
    mockHasDraftChanges = true;
    mockSaveNotifications.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    fireEvent.click(screen.getByRole('button', { name: /^Bildirimler/ }));

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Kaydet' })); });
    expect(screen.getByRole('heading', { name: 'Bildirimler' })).toBeDefined();

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Kaydet' })); });
    expect(screen.getByRole('heading', { name: 'Ayarlar' })).toBeDefined();
  });
});
