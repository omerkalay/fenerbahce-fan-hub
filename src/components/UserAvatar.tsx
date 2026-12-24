import { useState, type ReactNode } from 'react';
import { useAuth } from '../contexts/authContextDef';
import { getSignInErrorMessage } from '../utils/authHelpers';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';

interface UserAvatarProps {
  onOpenAdmin?: () => void;
  localAdminPreview?: boolean;
  /** The round fbhub logo, shown as it is. */
  children: ReactNode;
}

const BUTTON_CLASS = 'block rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400';

/** Makes the logo the way into the account: sign-in, or the menu with sign-out and the admin panel. */
const UserAvatar = ({ onOpenAdmin, localAdminPreview = false, children }: UserAvatarProps) => {
  const { user, isAdmin, signInWithGoogle, signOut } = useAuth();
  const [showModal, setShowModal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const closeModal = () => {
    setShowModal(false);
    setAuthError(null);
  };

  if (!user) {
    if (localAdminPreview && onOpenAdmin) {
      return (
        <button type="button" onClick={onOpenAdmin} className={BUTTON_CLASS} title="Yerel yönetim önizlemesi" aria-label="Yerel yönetim önizlemesi">
          {children}
        </button>
      );
    }
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setAuthError(null);
            setShowModal(true);
          }}
          className={BUTTON_CLASS}
          title="Giriş yap"
          aria-label="Giriş yap"
        >
          {children}
        </button>
        <GoogleSignInModal
          open={showModal}
          title="Hesap"
          heading="Giriş Yap"
          description="Oy kullan, bildirim al ve ayarlarını tüm cihazlarda senkronize tut."
          icon={
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-yellow-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          }
          authError={authError}
          onClose={closeModal}
        >
          <GoogleSignInButton
            onClick={async () => {
              try {
                const outcome = await signInWithGoogle();
                if (outcome !== 'cancelled') {
                  setAuthError(null);
                  setShowModal(false);
                }
              } catch (err) {
                setAuthError(getSignInErrorMessage(err));
                console.error('Google sign-in failed:', err);
              }
            }}
          />
        </GoogleSignInModal>
      </>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setShowMenu(!showMenu)}
        className={BUTTON_CLASS}
        title={user.displayName || 'Hesap'}
        aria-label="Hesap menüsü"
        aria-expanded={showMenu}
      >
        {children}
      </button>
      {showMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
          <div className="absolute right-0 top-12 bg-[var(--app-surface)] border border-white/10 rounded-xl p-3 z-50 min-w-[180px] shadow-2xl">
            <p className="text-sm text-white font-medium truncate">{user.displayName}</p>
            <p className="text-xs text-slate-400 truncate mb-2">{user.email}</p>
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onOpenAdmin();
                }}
                className="mb-1 w-full rounded-lg px-2 py-1.5 text-left text-sm font-semibold text-yellow-300 hover:bg-white/10"
              >
                Yönetim
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                setShowMenu(false);
                await signOut();
              }}
              className="w-full text-left text-sm text-red-400 hover:text-red-300 py-1.5 px-2 rounded-lg hover:bg-white/5 transition-colors"
            >
              Çıkış Yap
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default UserAvatar;
