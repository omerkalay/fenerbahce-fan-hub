import { ArrowLeft, Bell, ChevronRight, Palette } from 'lucide-react';
import CloseButton from './CloseButton';
import ModalViewport from './ModalViewport';
import { useEffect, useRef, useState } from 'react';
import type { NotificationOptions } from '../types';
import { useAuth } from '../contexts/authContextDef';
import { useTheme } from '../contexts/themeContextDef';
import useBackdrop from '../hooks/useBackdrop';
import type { BackdropId } from '../theme/backdrop';
import type { ThemeId } from '../theme/theme';
import { loadTextSize, saveTextSize, type TextSize } from '../theme/textSize';
import { getSignInErrorMessage } from '../utils/authHelpers';
import useNotificationPreferences from '../hooks/useNotificationPreferences';
import { useBackStep } from '../hooks/useBackStep';
import useBodyScrollLock from '../hooks/useBodyScrollLock';
import { countEnabledOptions } from '../utils/notificationHelpers';
import GoogleSignInModal, { GoogleSignInButton } from './GoogleSignInModal';

type SettingsPage = 'home' | 'appearance' | 'notifications';

interface NotificationSettingsProps {
  themeOnly?: boolean;
  isCupNight?: boolean;
}

const NotificationSettings = ({ themeOnly = false, isCupNight = false }: NotificationSettingsProps) => {
  const { user, loading: authLoading, signInWithGoogle } = useAuth();
  const { theme, setTheme, whiteKitEnabled } = useTheme();
  const [backdrop, setBackdrop] = useBackdrop(isCupNight);
  const [textSize, setTextSize] = useState<TextSize>(loadTextSize);
  const [page, setPage] = useState<SettingsPage | null>(null);
  const [showNotificationAuth, setShowNotificationAuth] = useState(false);
  const [openNotificationsAfterAuth, setOpenNotificationsAfterAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const headerButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const {
    selectedOptions,
    currentDraftOptions,
    hasDraftChanges,
    draftMatchCount,
    draftGeneralCount,
    hasActiveNotifications,
    isDeviceOff,
    isSaving,
    toggleOption,
    openDraft,
    closeDraft,
    saveNotifications
  } = useNotificationPreferences(user, !themeOnly && !authLoading);

  useBodyScrollLock(page !== null || (!themeOnly && showNotificationAuth));

  const handleOpenSettings = () => {
    setAuthError(null);
    setPage(themeOnly ? 'appearance' : 'home');
  };

  const handleClose = () => {
    closeDraft();
    setPage(null);
  };

  const handleBack = () => {
    closeDraft();
    setPage('home');
  };

  const handleOpenNotifications = () => {
    setAuthError(null);

    if (!user) {
      setPage(null);
      setShowNotificationAuth(true);
      return;
    }

    openDraft();
    setPage('notifications');
  };

  const handleCloseNotificationAuth = () => {
    setShowNotificationAuth(false);
    setOpenNotificationsAfterAuth(false);
    setAuthError(null);
  };

  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !dialogRef.current) return;

    const focusableElements = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (focusableElements.length === 0) return;

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  };

  const handleSave = async () => {
    const saved = await saveNotifications();
    if (saved) setPage('home');
  };

  useEffect(() => {
    if (page) headerButtonRef.current?.focus();
  }, [page]);

  useEffect(() => {
    if (!user || !openNotificationsAfterAuth) return;
    setShowNotificationAuth(false);
    setOpenNotificationsAfterAuth(false);
    openDraft();
    setPage('notifications');
  }, [openDraft, openNotificationsAfterAuth, user]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;

      if (showNotificationAuth) {
        handleCloseNotificationAuth();
      } else if (page === 'home' || (page && themeOnly)) {
        handleClose();
      } else if (page) {
        handleBack();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  });

  const themeOptions: Array<{
    id: ThemeId;
    label: string;
    description: string;
  }> = [
    {
      id: 'classic',
      label: 'Klasik Gece',
      description: 'Mevcut koyu, cam yüzeyli tasarım',
    },
    {
      id: 'white-kit',
      label: 'Beyaz Forma',
      description: 'Krem, altın ve lacivert baskı stili',
    },
  ];

  const backdropOptions: Array<{ id: BackdropId; label: string }> = [
    { id: 'motion', label: 'Hareketli' },
    { id: 'still', label: 'Sabit' },
    { id: 'plain', label: 'Düz renk' },
  ];

  const matchReminderOptions: Array<{ id: keyof NotificationOptions; label: string }> = [
    { id: 'threeHours', label: 'Maçtan 3 saat önce' },
    { id: 'oneHour', label: 'Maçtan 1 saat önce' },
    { id: 'thirtyMinutes', label: 'Maçtan 30 dakika önce' },
    { id: 'fifteenMinutes', label: 'Maçtan 15 dakika önce' }
  ];

  const selectionSummary = draftGeneralCount === 0 && draftMatchCount === 0
    ? 'Şu an hiçbir bildirim seçili değil.'
    : `${[
        draftGeneralCount > 0 ? `${draftGeneralCount} genel` : null,
        draftMatchCount > 0 ? `${draftMatchCount} maç` : null
      ].filter(Boolean).join(' ve ')} bildirimi açık.`;

  const activeCount = countEnabledOptions(selectedOptions);
  const notificationStatus = !user
    ? 'Giriş yap ve ayarla'
    : isDeviceOff ? 'Bu cihazda kapalı' : hasActiveNotifications ? `${activeCount} bildirim açık` : 'Şu an kapalı';
  const appearanceStatus = theme === 'classic'
    ? `Arka plan: ${backdropOptions.find((option) => option.id === backdrop)?.label}`
    : 'Beyaz Forma';
  const pageTitle = page === 'notifications' ? 'Bildirimler' : page === 'appearance' ? 'Görünüm' : 'Ayarlar';
  const canGoBack = page !== 'home' && !themeOnly;
  useBackStep(page !== null && canGoBack, handleBack);

  const renderNotificationOption = (
    id: keyof NotificationOptions,
    label: string,
    description?: string,
  ) => {
    const selected = Boolean(currentDraftOptions[id]);

    return (
      <label key={id} className={`notify-option ${selected ? 'is-selected' : ''}`}>
        <input
          type="checkbox"
          className="notify-input"
          checked={selected}
          onChange={() => toggleOption(id)}
        />
        <span className="notify-copy">
          <strong>{label}</strong>
          {description && <small>{description}</small>}
        </span>
        <span className="notify-switch" aria-hidden="true" />
      </label>
    );
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpenSettings}
        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-yellow-400 hover:scale-110 ${!themeOnly && hasActiveNotifications ? 'ring-2 ring-yellow-400/60 text-yellow-400/80' : ''}`}
        title="Ayarlar"
        aria-label="Ayarlar"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={!themeOnly && hasActiveNotifications ? 2 : 1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      </button>

      {page && (
        <ModalViewport
          onClose={handleClose}
          pullToClose={!hasDraftChanges}
          className="settings-backdrop settings-screen-viewport fixed inset-0 flex items-center justify-center z-[100] animate-fadeIn"
          onMouseDown={hasDraftChanges ? undefined : handleClose}
        >
          <div
            ref={dialogRef}
            className="settings-screen w-full max-w-md"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
            onKeyDown={handleDialogKeyDown}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="settings-screen-header">
              {canGoBack && (
                <button ref={headerButtonRef} type="button" onClick={handleBack} className="settings-nav" aria-label="Ayarlara dön">
                  <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
              <h2 id="settings-title">{pageTitle}</h2>
              <CloseButton ref={canGoBack ? undefined : headerButtonRef} onClick={handleClose} label="Ayarları kapat" className="ml-auto" />
            </div>

            {page === 'home' && (
              <div className="settings-page settings-menu">
                <button type="button" className="settings-row" onClick={handleOpenNotifications}>
                  <Bell className="settings-row-icon" aria-hidden="true" />
                  <span className="settings-row-copy">
                    <strong>Bildirimler</strong>
                    <small>{notificationStatus}</small>
                  </span>
                  <ChevronRight className="settings-row-arrow h-5 w-5" aria-hidden="true" />
                </button>
                <button type="button" className="settings-row" onClick={() => setPage('appearance')}>
                  <Palette className="settings-row-icon" aria-hidden="true" />
                  <span className="settings-row-copy">
                    <strong>Görünüm</strong>
                    <small>{appearanceStatus}</small>
                  </span>
                  <ChevronRight className="settings-row-arrow h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            )}

            {page === 'appearance' && (
              <div className="settings-page">
                <div className="settings-backdrop-row mb-7">
                  <span className="settings-group-title" id="settings-text-label">Yazı boyutu</span>
                  <div className="mx-5 flex rounded-xl bg-white/5 p-1" role="radiogroup" aria-labelledby="settings-text-label">
                    {([['normal', 'Normal'], ['large', 'Büyük']] as const).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={textSize === id}
                        onClick={() => { setTextSize(id); saveTextSize(id); }}
                        className={`min-h-11 flex-1 rounded-lg font-semibold ${id === 'large' ? 'text-base' : 'text-sm'} ${textSize === id ? 'bg-[var(--app-wash-strong)] text-white' : 'text-slate-400'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                {whiteKitEnabled && (
                  <div className="theme-options" role="radiogroup" aria-label="Tasarım teması">
                    {themeOptions.map((option) => {
                      const selected = theme === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={`theme-option ${selected ? 'is-selected' : ''}`}
                          onClick={() => setTheme(option.id)}
                        >
                          <span className={`theme-preview theme-preview-${option.id}`} aria-hidden="true">
                            <span className="theme-preview-nav" />
                            <span className="theme-preview-card">
                              <span />
                              <span />
                            </span>
                          </span>
                          <span className="theme-option-copy">
                            <strong>{option.label}</strong>
                            <small>{option.description}</small>
                          </span>
                          <span className="theme-option-check" aria-hidden="true">
                            {selected ? '✓' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {theme === 'classic' && (
                  <div className="settings-backdrop-row">
                    <span className="settings-group-title" id="settings-backdrop-label">Arka plan</span>
                    <div className="backdrop-options" role="radiogroup" aria-labelledby="settings-backdrop-label">
                      {backdropOptions.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={backdrop === option.id}
                          className={`backdrop-option ${backdrop === option.id ? 'is-selected' : ''}`}
                          onClick={() => setBackdrop(option.id)}
                        >
                          <span className={`backdrop-swatch backdrop-swatch-${option.id}`} aria-hidden="true" />
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <p className="settings-description settings-page-note">Seçimin bu cihazda saklanır.</p>
              </div>
            )}

            {page === 'notifications' && (
              <>
                <div className="notify-body">
                  {isDeviceOff && !hasDraftChanges && (
                    <div className="settings-section notify-group">
                      <p className="settings-description">
                        Bildirimlerin hesabında açık ama bu cihazda izin verilmemiş.
                      </p>
                      <button
                        type="button"
                        onClick={handleSave}
                        disabled={isSaving}
                        className="notify-button notify-button-primary mx-5 my-2 w-[calc(100%-2.5rem)]"
                      >
                        {isSaving ? 'Açılıyor...' : 'Bu cihazda aç'}
                      </button>
                    </div>
                  )}
                  <fieldset className="settings-section notify-group">
                    <legend>Duyurular</legend>
                    <div className="notify-list">
                      {renderNotificationOption(
                        'generalNotifications',
                        'Önemli duyurular',
                        'Kulüp haberleri ve toplu bildirimler',
                      )}
                      {renderNotificationOption(
                        'shares',
                        'Paylaşım bildirimleri',
                        'Ana ekrana eklenen fotoğraf ve linkler',
                      )}
                    </div>
                  </fieldset>

                  <fieldset className="settings-section notify-group">
                    <legend>Maç hatırlatmaları</legend>
                    <p className="settings-description">
                      Seçtiğin hatırlatmalar bütün maçlar için geçerli olur.
                    </p>
                    <div className="notify-list">
                      {matchReminderOptions.map((option) => renderNotificationOption(option.id, option.label))}
                    </div>
                  </fieldset>

                  <fieldset className="settings-section notify-group">
                    <legend>Canlı maç</legend>
                    <p className="settings-description">
                      Maç sırasında anlık bildirim alırsın.
                    </p>
                    <div className="notify-list">
                      {renderNotificationOption(
                        'liveGoals',
                        'Goller',
                        'Her gol ve VAR ile iptal edilen goller',
                      )}
                      {renderNotificationOption(
                        'liveMatchEvents',
                        'Maç başladı, devre arası ve maç sonu',
                        'Skorla birlikte kısa durum bildirimi',
                      )}
                      {renderNotificationOption(
                        'redCards',
                        'Kırmızı kart',
                        'İki takımdan biri kırmızı kart görünce haber alırsın',
                      )}
                    </div>
                  </fieldset>

                  <fieldset className="settings-section notify-group">
                    <legend>Takım ve rakipler</legend>
                    <div className="notify-list">
                      {renderNotificationOption(
                        'squadNews',
                        'Ceza ve sakatlık',
                        'Bir oyuncumuz cezalı duruma düşünce veya sakatlanınca haber alırsın',
                      )}
                      {renderNotificationOption(
                        'transfers',
                        'Transferler',
                        'Kadromuza biri katılınca veya ayrılınca haber alırsın',
                      )}
                      {renderNotificationOption(
                        'rivalDrops',
                        'Rakip puan kaybedince',
                        'Galatasaray, Beşiktaş ve Trabzonspor’un ligde işimize yarayan sonuçları',
                      )}
                      {renderNotificationOption(
                        'nationalGoals',
                        'Milli maçta golümüz',
                        'Bir oyuncumuz milli formayla gol atınca',
                      )}
                    </div>
                  </fieldset>

                  <fieldset className="settings-section notify-group">
                    <legend>Tahmin Ligi</legend>
                    <div className="notify-list">
                      {renderNotificationOption(
                        'predictionReminder',
                        'Tahmin hatırlatması',
                        'Tahmin yapmadıysan maçtan 1,5 saat önce hatırlatma alırsın',
                      )}
                      {renderNotificationOption(
                        'predictionResult',
                        'Tahminimin sonucu',
                        'Maç bitince kaç puan aldığını görürsün',
                      )}
                    </div>
                  </fieldset>

                  <fieldset className="settings-section notify-group">
                    <legend>Günlük kontrol</legend>
                    <div className="notify-list">
                      {renderNotificationOption(
                        'dailyCheck',
                        'Sabah 09:00 maç kontrolü',
                        'O gün maç varsa haber alırsın',
                      )}
                    </div>
                  </fieldset>
                </div>

                {hasDraftChanges && <div className="notify-footer">
                  <p className="notify-summary">{selectionSummary}</p>
                  <div className="notify-actions">
                    <button
                      type="button"
                      onClick={handleBack}
                      className="notify-button"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={!hasDraftChanges || isSaving}
                      className="notify-button notify-button-primary"
                    >
                      {isSaving ? 'Kaydediliyor...' : 'Kaydet'}
                    </button>
                  </div>
                </div>}
              </>
            )}
          </div>
        </ModalViewport>
      )}

      {!themeOnly && <GoogleSignInModal
        open={showNotificationAuth}
        title="Bildirim Ayarları"
        heading="Bildirim almak için giriş yap"
        description="Google hesabınla giriş yap, bildirim ayarların tüm cihazlarda senkronize kalsın."
        icon={
          <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-yellow-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
        }
        authError={authError}
        onClose={handleCloseNotificationAuth}
        footer={<p className="text-xs text-slate-400 mt-4">Giriş yaparak bildirim tercihlerini kaydedebilirsin.</p>}
      >
        <GoogleSignInButton
          onClick={async () => {
            try {
              const outcome = await signInWithGoogle();
              if (outcome !== 'cancelled') {
                setAuthError(null);
                setOpenNotificationsAfterAuth(true);
              }
            } catch (signInError) {
              setAuthError(getSignInErrorMessage(signInError));
              console.error('Google sign-in failed:', signInError);
            }
          }}
        />
      </GoogleSignInModal>}
    </>
  );
};

export default NotificationSettings;
