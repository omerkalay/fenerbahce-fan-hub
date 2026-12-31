import { useState, type ReactNode } from 'react';
import { LogOut, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../contexts/authContextDef';
import { getSignInErrorMessage } from '../utils/authHelpers';
import { fetchFanName } from '../services/api';
import BottomSheet from './BottomSheet';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';

interface UserAvatarProps {
  onOpenAdmin?: () => void;
  localAdminPreview?: boolean;
  /** The round fbhub logo, shown as it is. */
  children: ReactNode;
}

const BUTTON_CLASS = 'block rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yellow-400';
const MENU_ROW = 'flex h-14 w-full items-center gap-4 px-5 text-left text-base font-semibold text-[var(--app-text)] transition-colors hover:bg-[var(--app-wash)] active:bg-[var(--app-wash)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-yellow-400';

/** Makes the logo the way into the account: sign-in, or the menu with sign-out and the admin panel. */
const UserAvatar = ({ onOpenAdmin, localAdminPreview = false, children }: UserAvatarProps) => {
  const { user, isAdmin, signInWithGoogle, signOut } = useAuth();
  const [showModal, setShowModal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // A fan without a name finds their own number here, as the tables show it.
  const [tableName, setTableName] = useState<{ uid: string; name: string } | null>(null);
  const openMenu = () => {
    setShowMenu(!showMenu);
    if (!user || user.displayName?.trim() || tableName?.uid === user.uid) return;
    void fetchFanName(user)
      .then((name) => setTableName({ uid: user.uid, name }))
      .catch((error) => console.error('Fan name could not be loaded:', error));
  };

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

  const accountName = user.displayName?.trim() || (tableName?.uid === user.uid ? tableName.name : 'Hesap');

  return (
    <div className="relative">
      <button
        type="button"
        onClick={openMenu}
        className={BUTTON_CLASS}
        title={accountName}
        aria-label="Hesap menüsü"
        aria-expanded={showMenu}
      >
        {children}
      </button>
      {showMenu && (
        <BottomSheet title={accountName} subtitle={user.email ?? undefined} onClose={() => setShowMenu(false)}>
          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={() => {
                setShowMenu(false);
                onOpenAdmin();
              }}
              className={MENU_ROW}
            >
              <SlidersHorizontal className="h-[22px] w-[22px] shrink-0 text-[var(--app-accent)]" aria-hidden="true" />
              Yönetim
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              setShowMenu(false);
              await signOut();
            }}
            className={MENU_ROW}
          >
            <LogOut className="h-[22px] w-[22px] shrink-0 text-[var(--app-accent)]" aria-hidden="true" />
            Çıkış Yap
          </button>
        </BottomSheet>
      )}
    </div>
  );
};

export default UserAvatar;
