// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { User } from 'firebase/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockSetTheme = vi.fn();
const mockOpenDraft = vi.fn();
const mockCloseDraft = vi.fn();
const mockSignInWithGoogle = vi.fn();
let mockUser: User | null = null;
let mockTheme: 'classic' | 'white-kit' = 'classic';
let mockWhiteKitEnabled = true;

vi.mock('../contexts/authContextDef', () => ({
  useAuth: () => ({
    user: mockUser,
    signInWithGoogle: mockSignInWithGoogle,
  }),
}));

vi.mock('../contexts/themeContextDef', () => ({
  useTheme: () => ({
    theme: mockTheme,
    setTheme: mockSetTheme,
    whiteKitEnabled: mockWhiteKitEnabled,
  }),
}));

vi.mock('../hooks/useBodyScrollLock', () => ({
  default: vi.fn(),
}));

vi.mock('../hooks/useNotificationPreferences', () => ({
  default: () => ({
    currentDraftOptions: {
      generalNotifications: false,
      threeHours: false,
      oneHour: false,
      thirtyMinutes: false,
      fifteenMinutes: false,
      dailyCheck: false,
    },
    hasDraftChanges: false,
    draftMatchCount: 0,
    draftGeneralCount: 0,
    hasActiveNotifications: false,
    isSaving: false,
    toggleOption: vi.fn(),
    openDraft: mockOpenDraft,
    closeDraft: mockCloseDraft,
    saveNotifications: vi.fn(),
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

describe('NotificationSettings general settings flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = null;
    mockTheme = 'classic';
    mockWhiteKitEnabled = true;
    window.localStorage.clear();
  });

  it('lets a signed-out user open settings and choose the white-kit theme', () => {
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    expect(screen.getByRole('dialog', { name: 'Ayarlar' })).toBeDefined();

    fireEvent.click(screen.getByRole('radio', {
      name: 'Beyaz Forma Krem, altın ve lacivert baskı stili',
    }));

    expect(mockSetTheme).toHaveBeenCalledWith('white-kit');
  });

  it('keeps theme selection visible while hiding notification actions in theme-only mode', () => {
    render(<NotificationSettings themeOnly />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));

    expect(screen.getByRole('radio', {
      name: 'Beyaz Forma Krem, altın ve lacivert baskı stili',
    })).toBeDefined();
    expect(screen.queryByText('Bildirimler')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Giriş yap ve ayarla' })).toBeNull();
  });

  it('hides the theme choice while the white kit is switched off, keeping the backdrop choice', () => {
    mockWhiteKitEnabled = false;
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));

    expect(screen.queryByRole('radiogroup', { name: 'Tasarım teması' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Hareketli' }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('radio', { name: 'Düz renk' }));
    expect(screen.getByRole('radio', { name: 'Düz renk' }).getAttribute('aria-checked')).toBe('true');
    expect(window.localStorage.getItem(BACKDROP_STORAGE_KEY)).toBe('plain');
  });

  it('asks for sign-in only when a signed-out user opens notifications', () => {
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    expect(screen.queryByTestId('sign-in-modal')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Giriş yap ve ayarla' }));
    expect(screen.getByTestId('sign-in-modal')).toBeDefined();
  });

  it('opens notification preferences directly for a signed-in user', () => {
    mockUser = { uid: 'user-1' } as User;
    render(<NotificationSettings />);

    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bildirim ayarlarını aç' }));

    expect(mockOpenDraft).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Bildirim Ayarları' })).toBeDefined();
    expect(screen.queryByTestId('sign-in-modal')).toBeNull();
  });
});
