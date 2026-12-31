import BottomSheet from './BottomSheet';
import type { ReactNode } from 'react';

interface GoogleSignInButtonProps {
  onClick: () => void | Promise<void>;
}

interface GoogleSignInModalProps {
  open: boolean;
  title: string;
  heading: string;
  description: string;
  icon: ReactNode;
  authError?: string | null;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export const GoogleSignInButton = ({ onClick }: GoogleSignInButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    className="flex min-h-12 w-full items-center justify-center gap-3 rounded-2xl bg-white px-6 text-[0.9375rem] font-bold text-gray-900 transition-colors hover:bg-gray-100"
  >
    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
    Google ile Giriş Yap
  </button>
);

const GoogleSignInModal = ({
  open,
  title,
  heading,
  description,
  icon,
  authError,
  onClose,
  children,
  footer
}: GoogleSignInModalProps) => {
  if (!open) return null;

  return (
    <BottomSheet title={title} onClose={onClose}>
      <div className="px-5 pb-4 pt-1">
        <div className="mb-6 flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/10">{icon}</span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[var(--app-text)]">{heading}</h3>
            <p className="mt-0.5 text-[0.8125rem] leading-5 text-[var(--app-muted)]">{description}</p>
          </div>
        </div>
        {children}
        {authError && <p role="alert" className="mt-4 text-[0.8125rem] leading-5 text-amber-300">{authError}</p>}
        <div className="text-center">{footer}</div>
      </div>
    </BottomSheet>
  );
};

export default GoogleSignInModal;
